-- Accelerator onboarding tests (migration 0014). Runs inside a transaction and rolls back.
-- Run with: psql "$DATABASE_URL" -f supabase/tests/accelerator_onboarding.sql
-- Any failed check raises an exception naming the rule.

begin;

create or replace function pg_temp.as_user(p_email text) returns void language plpgsql as $$
declare uid uuid := (select id from auth.users where email = p_email);
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.headers', '{}', true);
  set local role authenticated;
end $$;

create or replace function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('request.headers', '{}', true);
  set local role anon;
end $$;

create or replace function pg_temp.as_worker() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  perform set_config('request.headers', '{}', true);
  set local role service_role;
end $$;

create or replace function pg_temp.check(p_ok boolean, p_name text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'check failed: %', p_name; end if;
  raise notice 'ok: %', p_name;
end $$;

create or replace function pg_temp.fails(p_sql text, p_name text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok: % (%)', p_name, sqlerrm;
    return;
  end;
  raise exception 'check failed (no error): %', p_name;
end $$;

-- Token hashes must match what the server computes (Node: sha256 hex of the UTF-8 token).
select pg_temp.check(private.token_hash('abc') = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'token hash matches sha256 hex');

reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('cccccccc-0000-0000-0000-000000000001', 'lead@hub.test', '{}'),
  ('cccccccc-0000-0000-0000-000000000002', 'mate@hub.test', '{}'),
  ('cccccccc-0000-0000-0000-000000000003', 'stranger@else.test', '{}'),
  ('cccccccc-0000-0000-0000-000000000004', 'op@platform.test', '{}'),
  ('cccccccc-0000-0000-0000-000000000005', 'self@apply.test', '{}');
alter table public.profiles disable trigger protect_profile;
update public.profiles set role = 'operator' where email = 'op@platform.test';
alter table public.profiles enable trigger protect_profile;
create temp table t (k text primary key, v uuid);
grant all on t to anon, authenticated, service_role;

-- 1. The public form (inserted by the server with worker credentials).
select pg_temp.as_worker();
with x as (
  insert into public.organization_applications (org_name, kind, website, country, city, description, contact_name, contact_email)
  values ('Hub Ventures', 'accelerator', 'https://hub.test', 'EG', 'Cairo', 'We run two cohorts a year for early startups.', 'Lead Person', 'Lead@Hub.test')
  returning id)
insert into t select 'app', id from x;
select pg_temp.fails($$insert into public.organization_applications (org_name, kind, country, description, contact_name, contact_email)
  values ('Hub Again', 'incubator', 'EG', 'A second open application from the same person.', 'Lead', 'lead@hub.test')$$,
  'one pending application per contact email');
reset role;
select pg_temp.check((select count(*) = 1 from public.notifications n join public.profiles p on p.id = n.user_id
  where p.email = 'op@platform.test' and n.kind = 'org_application'), 'operators get an in-app notice');

select pg_temp.as_anon();
select pg_temp.check((select count(*) = 0 from public.organization_applications), 'anon cannot read applications');
select pg_temp.fails($$insert into public.organization_applications (org_name, kind, country, description, contact_name, contact_email)
  values ('Spam', 'other', 'EG', 'Writing straight to the table from the browser.', 'Spam', 'spam@x.test')$$,
  'anon cannot insert applications directly');
reset role;
select pg_temp.as_user('stranger@else.test');
select pg_temp.check((select count(*) = 0 from public.organization_applications), 'founders cannot read applications');
select pg_temp.fails($$select * from public.approve_organization_application((select v from t where k = 'app'), repeat('a', 64), false)$$,
  'only operators approve');

-- 2. Approval creates the organization and an admin invite for the contact.
reset role;
select pg_temp.as_user('op@platform.test');
insert into t select 'org', organization_id from public.approve_organization_application((select v from t where k = 'app'), private.token_hash('tok-lead'), false);
select pg_temp.check((select name = 'Hub Ventures' and kind = 'accelerator' and country = 'EG' and not can_publish
  from public.organizations where id = (select v from t where k = 'org')), 'approval creates the organization from the application');
select pg_temp.check((select status = 'approved' and organization_id = (select v from t where k = 'org') and reviewed_at is not null
  from public.organization_applications where id = (select v from t where k = 'app')), 'application marked approved');
select pg_temp.fails($$select * from public.approve_organization_application((select v from t where k = 'app'), repeat('b', 64), false)$$,
  'an application is decided once');

-- 3. The invite link.
reset role;
select pg_temp.as_anon();
select pg_temp.check((select state = 'valid' and email = 'lead@hub.test' and role = 'admin' and organization_name = 'Hub Ventures' and has_account
  from public.org_invite_preview('tok-lead')), 'preview shows the invite to whoever holds the link');
select pg_temp.check((select count(*) = 0 from public.org_invite_preview('wrong-token')), 'a wrong token shows nothing');
select pg_temp.fails($$select public.accept_org_invite('tok-lead')$$, 'anon cannot accept');
reset role;
select pg_temp.as_user('stranger@else.test');
select pg_temp.fails($$select public.accept_org_invite('tok-lead')$$, 'a forwarded link does not work for another account');
reset role;
select pg_temp.as_user('lead@hub.test');
select pg_temp.check(public.accept_org_invite('tok-lead') = (select v from t where k = 'org'), 'the invited account joins');
select pg_temp.check(public.accept_org_invite('tok-lead') = (select v from t where k = 'org'), 'accepting twice is harmless');
select pg_temp.check((select role = 'admin' from public.organization_members where user_id = auth.uid()), 'contact joins as admin');
select pg_temp.check((select state = 'accepted' from public.org_invite_preview('tok-lead')), 'used invite shows as accepted');

-- 4. Admins invite their team.
insert into t select 'inv_mate', public.create_org_invite((select v from t where k = 'org'), ' Mate@Hub.test ', 'member', private.token_hash('tok-mate-1'));
insert into t select 'inv_mate2', public.create_org_invite((select v from t where k = 'org'), 'mate@hub.test', 'member', private.token_hash('tok-mate-2'));
select pg_temp.check((select v from t where k = 'inv_mate') = (select v from t where k = 'inv_mate2'), 'resending renews the same invite');
select pg_temp.check((select count(*) = 0 from public.org_invite_preview('tok-mate-1')), 'resending retires the old link');
select pg_temp.fails($$select public.create_org_invite((select v from t where k = 'org'), 'lead@hub.test', 'member', repeat('c', 64))$$,
  'cannot invite an existing member');
select pg_temp.check((select count(*) = 1 from public.organization_invites where accepted_at is null), 'admin sees open invites');
reset role;
select pg_temp.as_user('stranger@else.test');
select pg_temp.fails($$select public.create_org_invite((select v from t where k = 'org'), 'x@y.test', 'member', repeat('d', 64))$$,
  'outsiders cannot invite');
select pg_temp.check((select count(*) = 0 from public.organization_invites), 'outsiders see no invites');
select pg_temp.fails($$select * from public.org_team((select v from t where k = 'org'))$$, 'outsiders cannot list the team');
reset role;
select pg_temp.as_user('mate@hub.test');
select pg_temp.check(public.accept_org_invite('tok-mate-2') = (select v from t where k = 'org'), 'teammate joins');
select pg_temp.check((select role = 'member' from public.organization_members where user_id = auth.uid()), 'teammate is a member');
select pg_temp.check((select count(*) = 2 from public.organization_members where organization_id = (select v from t where k = 'org')),
  'members see their whole team');
select pg_temp.check((select count(*) = 2 from public.org_team((select v from t where k = 'org'))), 'team list for members');
select pg_temp.fails($$select public.create_org_invite((select v from t where k = 'org'), 'x@y.test', 'member', repeat('e', 64))$$,
  'members (not admins) cannot invite');
select pg_temp.fails($$select public.remove_org_member((select v from t where k = 'org'), 'cccccccc-0000-0000-0000-000000000001')$$,
  'members cannot remove the admin');
select pg_temp.check((select count(*) = 0 from public.organization_invites), 'members do not see invites');

-- 5. Admin housekeeping: revoke, expiry, last-admin guard.
reset role;
select pg_temp.as_user('lead@hub.test');
insert into t select 'inv_x', public.create_org_invite((select v from t where k = 'org'), 'stranger@else.test', 'member', private.token_hash('tok-x'));
select public.revoke_org_invite((select v from t where k = 'inv_x'));
select pg_temp.check((select state = 'revoked' from public.org_invite_preview('tok-x')), 'revoked invite shows as revoked');
reset role;
select pg_temp.as_user('stranger@else.test');
select pg_temp.fails($$select public.accept_org_invite('tok-x')$$, 'revoked invite cannot be used');
reset role;
select pg_temp.as_user('lead@hub.test');
insert into t select 'inv_y', public.create_org_invite((select v from t where k = 'org'), 'stranger@else.test', 'member', private.token_hash('tok-y'));
reset role;
update public.organization_invites set expires_at = now() - interval '1 minute' where id = (select v from t where k = 'inv_y');
select pg_temp.as_user('stranger@else.test');
select pg_temp.fails($$select public.accept_org_invite('tok-y')$$, 'expired invite cannot be used');
reset role;
select pg_temp.as_user('lead@hub.test');
select pg_temp.fails($$select public.remove_org_member((select v from t where k = 'org'), auth.uid())$$, 'the last admin cannot leave');
select pg_temp.fails($$select public.set_org_member_role((select v from t where k = 'org'), auth.uid(), 'member')$$, 'the last admin cannot step down');
select public.set_org_member_role((select v from t where k = 'org'), 'cccccccc-0000-0000-0000-000000000002', 'admin');
select public.set_org_member_role((select v from t where k = 'org'), auth.uid(), 'member');
select pg_temp.check((select role = 'member' from public.organization_members where user_id = auth.uid()), 'an admin can step down once another admin exists');
reset role;
select pg_temp.as_user('mate@hub.test');
select public.remove_org_member((select v from t where k = 'org'), 'cccccccc-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) = 1 from public.organization_members where organization_id = (select v from t where k = 'org')), 'admin removes a teammate');

-- 6. Account created on the invite page is confirmed by the worker, and only that account.
reset role;
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ('cccccccc-0000-0000-0000-000000000006', 'new@hub.test', '{}', null);
select pg_temp.as_user('mate@hub.test');
select public.create_org_invite((select v from t where k = 'org'), 'new@hub.test', 'member', private.token_hash('tok-new'));
select pg_temp.fails($$select public.worker_confirm_invited_signup('tok-new', 'cccccccc-0000-0000-0000-000000000006')$$, 'only the worker confirms');
reset role;
select pg_temp.as_worker();
select pg_temp.check(not public.worker_confirm_invited_signup('tok-new', 'cccccccc-0000-0000-0000-000000000003'), 'cannot confirm a different account');
select pg_temp.check(not public.worker_confirm_invited_signup('wrong', 'cccccccc-0000-0000-0000-000000000006'), 'cannot confirm without the token');
select pg_temp.check(public.worker_confirm_invited_signup('tok-new', 'cccccccc-0000-0000-0000-000000000006'), 'worker confirms the invited new account');
reset role;
select pg_temp.check((select email_confirmed_at is not null from auth.users where id = 'cccccccc-0000-0000-0000-000000000006'), 'account is confirmed');

-- 7. Someone who applied while signed in with the contact email joins on approval; rejection.
select pg_temp.as_worker();
insert into public.organization_applications (org_name, kind, country, description, contact_name, contact_email, applicant_id)
values ('Self Lab', 'incubator', 'SA', 'An incubator applying while signed in to Tashbek.', 'Self', 'self@apply.test', 'cccccccc-0000-0000-0000-000000000005');
insert into public.organization_applications (org_name, kind, country, description, contact_name, contact_email)
values ('Nope Inc', 'other', 'EG', 'An application the platform team turns down.', 'Nope', 'nope@x.test');
reset role;
select pg_temp.as_user('op@platform.test');
select pg_temp.check((select joined from public.approve_organization_application(
  (select id from public.organization_applications where org_name = 'Self Lab'), private.token_hash('tok-self'), true)), 'signed-in applicant joins at approval');
select pg_temp.check((select o.can_publish from public.organizations o where o.name = 'Self Lab'), 'operator can allow publishing at approval');
select public.reject_organization_application((select id from public.organization_applications where org_name = 'Nope Inc'), 'Not a fit yet');
select pg_temp.check((select status = 'rejected' and decision_note = 'Not a fit yet' from public.organization_applications where org_name = 'Nope Inc'), 'rejection recorded');
select pg_temp.fails($$select public.reject_organization_application((select id from public.organization_applications where org_name = 'Nope Inc'), null)$$, 'rejected once');
reset role;
select pg_temp.check((select role = 'admin' from public.organization_members m join public.organizations o on o.id = m.organization_id
  where o.name = 'Self Lab' and m.user_id = 'cccccccc-0000-0000-0000-000000000005'), 'applicant is admin of their new organization');

reset role;
rollback;
