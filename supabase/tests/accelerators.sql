-- Accelerator dashboard tests (migration 0011). Runs inside a transaction and rolls back,
-- so it is safe against any database that has the seed data (supabase/seed.sql).
-- Run with: psql "$DATABASE_URL" -f supabase/tests/accelerators.sql
-- Any failed check raises an exception naming the rule.

begin;

create or replace function pg_temp.as_user(p_email text) returns void language plpgsql as $$
declare uid uuid := (select id from auth.users where email = p_email);
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.headers', '{}', true);
  set local role authenticated;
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

-- Fixtures as the table owner: an accelerator with one member, a second accelerator, an operator.
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'member@accel.test', '{}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'other@accel.test', '{}'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'op@accel.test', '{}');
alter table public.profiles disable trigger protect_profile;
update public.profiles set role = 'operator' where email = 'op@accel.test';
alter table public.profiles enable trigger protect_profile;
insert into public.organizations (id, name, website) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'Test Accelerator', 'https://accel.test'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'Other Accelerator', null);
insert into public.organization_members (organization_id, user_id) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000002');

create temp table t_opp (id uuid);
grant all on t_opp to authenticated;

-- A member drafts a program for their own organization.
reset role;
select pg_temp.as_user('member@accel.test');
with x as (
  insert into public.opportunities (created_by, organization_id, title_ar, type, organizer_name, description_ar,
    application_url, deadline, location_type, benefit_types, status, accepts_applications)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'برنامج تجريبي', 'accelerator',
    'Anything', 'وصف', 'https://accel.test/apply', current_date + 30, 'online', array['mentorship'], 'published', true)
  returning id)
insert into t_opp select id from x;
select pg_temp.check((select status = 'draft' and organizer_name = 'Test Accelerator' and organizer_url = 'https://accel.test'
  from public.opportunities where id = (select id from t_opp)), 'member insert is forced to draft and carries the org name');
select pg_temp.check((select count(*) = 1 from public.opportunities where organization_id is not null), 'member sees own org draft');
select pg_temp.check((select count(*) from public.opportunities where status = 'draft' and organization_id is null) = 0,
  'member does not see platform drafts');
select pg_temp.fails($$insert into public.opportunities (created_by, organization_id, title_ar, type, organizer_name, description_ar,
    application_url, deadline, location_type, benefit_types) values ('aaaaaaaa-0000-0000-0000-000000000001',
    'bbbbbbbb-0000-0000-0000-000000000002', 'x x', 'grant', 'x x', 'x', 'https://x.test/a', current_date + 9, 'online', array['training'])$$,
  'member cannot post for another organization');
select pg_temp.fails($$insert into public.opportunities (created_by, title_ar, type, organizer_name, description_ar,
    application_url, deadline, location_type, benefit_types) values ('aaaaaaaa-0000-0000-0000-000000000001',
    'x x', 'grant', 'x x', 'x', 'https://x.test/a', current_date + 9, 'online', array['training'])$$,
  'member cannot post without an organization');
select pg_temp.fails($$update public.opportunities set status = 'published' where id = (select id from t_opp)$$,
  'member cannot publish without can_publish');
update public.opportunities set organization_id = 'bbbbbbbb-0000-0000-0000-000000000002', title_ar = 'برنامج معدل'
 where id = (select id from t_opp);
select pg_temp.check((select organization_id = 'bbbbbbbb-0000-0000-0000-000000000001' and title_ar = 'برنامج معدل'
  from public.opportunities where id = (select id from t_opp)), 'member edits but cannot move the program to another org');
select public.request_opportunity_review((select id from t_opp));
select pg_temp.check((select review_requested_at is not null from public.opportunities where id = (select id from t_opp)), 'member can request review');
select pg_temp.check((select count(*) = 0 from public.applications), 'member sees no applications yet');
update public.opportunities set title_ar = 'محاولة' where organization_id is null;
select pg_temp.check(not exists (select 1 from public.opportunities where title_ar = 'محاولة'), 'member cannot edit platform opportunities (no rows touched)');

-- The other accelerator sees nothing of it.
reset role;
select pg_temp.as_user('other@accel.test');
select pg_temp.check((select count(*) = 0 from public.opportunities where id = (select id from t_opp)), 'other org cannot see the draft');
select pg_temp.fails($$select public.request_opportunity_review((select id from t_opp))$$, 'other org cannot request review');

-- The operator publishes it; review flag clears.
reset role;
select pg_temp.as_user('op@accel.test');
update public.opportunities set status = 'published' where id = (select id from t_opp);
select pg_temp.check((select status = 'published' and review_requested_at is null and published_at is not null
  from public.opportunities where id = (select id from t_opp)), 'operator publishes and the review flag clears');
select pg_temp.check((select organizer_name = 'Test Accelerator' from public.opportunities where id = (select id from t_opp)), 'operator edit keeps the name');

-- A founder applies; second apply is a no-op; founder cannot read the applications table.
reset role;
select pg_temp.as_user('fawtara@seed.invalid');
select pg_temp.check(public.apply_to_opportunity((select id from t_opp), 'نحن مهتمون') is not null, 'founder applies');
select pg_temp.check(public.apply_to_opportunity((select id from t_opp), 'again') is not null, 'second apply returns the same application');
select pg_temp.check((select count(*) = 1 from public.my_applications()), 'founder lists own application');
select pg_temp.check((select count(*) = 0 from public.applications), 'founder cannot read applications directly');
select pg_temp.fails($$select * from public.org_applicants((select id from t_opp))$$, 'founder cannot list applicants');
select pg_temp.fails($$insert into public.applications (opportunity_id, company_id) select (select id from t_opp), id from public.companies limit 1$$,
  'founder cannot insert applications directly');
reset role;
select pg_temp.fails($$select pg_temp.as_user('sayola@seed.invalid'); select public.apply_to_opportunity((select id from public.opportunities where organization_id is null and status = 'published' limit 1))$$,
  'cannot apply where the opportunity does not accept applications');
reset role;
select pg_temp.as_user('sayola@seed.invalid');
select public.apply_to_opportunity((select id from t_opp));

-- The member sees both applicants with contact details, reviews one, gets notified.
reset role;
select pg_temp.as_user('member@accel.test');
select pg_temp.check((select count(*) = 2 from public.org_applicants((select id from t_opp))), 'member lists both applicants');
select pg_temp.check((select bool_and(contact_email is not null) from public.org_applicants((select id from t_opp))), 'member sees contact email of applicants');
select pg_temp.check((select count(*) = 2 from public.notifications where kind = 'application_received'), 'member got two in-app notices');
select public.review_application((select application_id from public.org_applicants((select id from t_opp)) where company_name ilike '%' limit 1), 'shortlisted', 'strong team');
select pg_temp.check((select count(*) = 1 from public.applications where status = 'shortlisted'), 'member shortlists an applicant');
select pg_temp.check((select count(*) = 0 from public.companies), 'member cannot read companies directly');
delete from public.opportunities where id = (select id from t_opp);
reset role;
select pg_temp.check(exists (select 1 from public.opportunities where id = (select id from t_opp)), 'member cannot delete a published program');
reset role;
select pg_temp.as_user('member@accel.test');
update public.opportunities set status = 'closed' where id = (select id from t_opp);
select pg_temp.check((select status = 'closed' from public.opportunities where id = (select id from t_opp)), 'member can close the program');
select pg_temp.fails($$update public.opportunities set status = 'draft' where id = (select id from t_opp)$$, 'member cannot reopen as draft');

reset role;
select pg_temp.as_user('other@accel.test');
select pg_temp.fails($$select * from public.org_applicants((select id from t_opp))$$, 'other org cannot list applicants');
select pg_temp.check((select count(*) = 0 from public.applications), 'other org cannot read applications');

-- Founder withdraws only while the application is new.
reset role;
select pg_temp.as_user('fawtara@seed.invalid');
select public.withdraw_application((select id from t_opp));
reset role;
select pg_temp.as_user('sayola@seed.invalid');
select public.withdraw_application((select id from t_opp));
reset role;
select pg_temp.check((select count(*) = 1 from public.applications), 'only the unreviewed application was withdrawn');

-- can_publish lets a member publish directly.
update public.organizations set can_publish = true where id = 'bbbbbbbb-0000-0000-0000-000000000002';
reset role;
select pg_temp.as_user('other@accel.test');
insert into public.opportunities (created_by, organization_id, title_ar, type, organizer_name, description_ar,
    application_url, deadline, location_type, benefit_types, status)
values ('aaaaaaaa-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'منحة', 'grant', 'x x', 'x',
    'https://x.test/a', current_date + 9, 'online', array['training'], 'published');
select pg_temp.check((select count(*) = 1 from public.opportunities where organization_id = 'bbbbbbbb-0000-0000-0000-000000000002' and status = 'published'),
  'org with can_publish publishes directly');
reset role;
select pg_temp.as_user('member@accel.test');
update public.organizations set can_publish = true;
reset role;
select pg_temp.check((select not can_publish from public.organizations where id = 'bbbbbbbb-0000-0000-0000-000000000001'), 'member cannot grant their org can_publish');
reset role;
select pg_temp.as_user('member@accel.test');
select pg_temp.fails($$insert into public.organization_members (organization_id, user_id) values ('bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001')$$,
  'member cannot add themselves to another org');

reset role;
rollback;
