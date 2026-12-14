-- Checks for talent profiles, equity roles and connections (migration 0017). Runs in a transaction
-- and rolls back; every fixture is created here. Run with: psql "$DATABASE_URL" -f supabase/tests/talent_equity.sql
-- Any failed check raises an exception naming it.

begin;

create or replace function pg_temp.as_uid(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.headers', '{}', true);
  set local role authenticated;
end $$;

create or replace function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.headers', '{}', true);
  set local role anon;
end $$;

create or replace function pg_temp.as_admin() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
end $$;

create or replace function pg_temp.check(p_ok boolean, p_name text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'talent check failed: %', p_name; end if;
  raise notice 'ok: %', p_name;
end $$;

create or replace function pg_temp.user(p_email text, p_role public.user_role default 'founder') returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) values (v, p_email);
  insert into public.profiles (id, email) values (v, p_email) on conflict (id) do nothing;
  if p_role <> 'founder' then update public.profiles set role = p_role where id = v; end if;
  return v;
end $$;

create or replace function pg_temp.company(p_owner uuid, p_name text) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.companies (owner_id, company_name, country, legal_status, team_size, one_liner, sectors, business_model,
    stage, customer_description, target_markets, revenue_status, funding_raised, needs, languages, founder_name, founder_role,
    contact_email, consent_privacy_at)
  values (p_owner, p_name, 'EG', 'not_registered', '1', 'test one liner for the talent checks', array[(select slug from public.sectors order by slug limit 1)],
    array['saas'], 'idea', 'test customers for the talent checks', array['EG'], '10k_100k', '50k_250k', array['funding'], array['ar'],
    'Test', 'CEO', 'talent-company@example.invalid', now())
  returning id into v;
  return v;
end $$;

do $$
declare
  op uuid; founder uuid; founder2 uuid; tal uuid; tal2 uuid; plain uuid;
  cid uuid; cid2 uuid; rid uuid; rid2 uuid; xid uuid; n int; failed boolean; st text; sector text; em text;
begin
  select slug into sector from public.sectors order by slug limit 1;
  perform pg_temp.as_admin();
  op := pg_temp.user('talent-op@example.invalid', 'operator');
  founder := pg_temp.user('talent-founder@example.invalid');
  founder2 := pg_temp.user('talent-founder2@example.invalid');
  tal := pg_temp.user('talent-one@example.invalid');
  tal2 := pg_temp.user('talent-two@example.invalid');
  plain := pg_temp.user('talent-plain@example.invalid');
  cid := pg_temp.company(founder, 'Talent Test Co');
  cid2 := pg_temp.company(founder2, 'Talent Test Co Two');

  -- Talent signs up: live at once, cannot hide or unhide themselves.
  perform pg_temp.as_uid(tal);
  insert into public.talent_profiles (user_id, display_name, primary_role, country, contact_email, skills, sectors, compensation_types, work_modes, availability_hours, hidden_at)
  values (tal, 'Test Talent', 'engineering', 'EG', 'talent-one@example.invalid', array['react','postgres'], array[sector], array['equity','cofounder'], array['remote'], 20, now());
  perform pg_temp.check((select hidden_at from public.talent_profiles where user_id = tal) is null, 'talent cannot hide or unhide themselves on insert');
  failed := false;
  begin insert into public.talent_profiles (user_id, display_name, primary_role, country, contact_email) values (tal2, 'X Y', 'design', 'EG', 'x@example.invalid');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot create a talent profile for another account');
  failed := false;
  begin update public.talent_profiles set sectors = array['no-such-sector'] where user_id = tal;
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'unknown sector rejected');
  failed := false;
  begin update public.talent_profiles set compensation_types = array['salary'] where user_id = tal;
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'unknown compensation type rejected');
  select count(*) into n from public.talent_directory();
  perform pg_temp.check(n = 0, 'talent without a company cannot browse talent');

  perform pg_temp.as_uid(tal2);
  insert into public.talent_profiles (user_id, display_name, primary_role, country, contact_email, is_open)
  values (tal2, 'Paused Talent', 'design', 'EG', 'talent-two@example.invalid', false);
  select count(*) into n from public.talent_profiles;
  perform pg_temp.check(n = 1, 'talent sees only their own profile');

  -- Visitors and plain accounts see no talent.
  perform pg_temp.as_anon();
  failed := false;
  begin select count(*) into n from public.talent_profiles;
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'anon cannot read talent_profiles');
  failed := false;
  begin select count(*) into n from public.talent_directory();
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'anon cannot call talent_directory');
  perform pg_temp.as_uid(plain);
  select count(*) into n from public.talent_directory();
  perform pg_temp.check(n = 0, 'a plain account sees no talent');

  -- A company owner browses: open profiles only, never contact details (the function has none).
  perform pg_temp.as_uid(founder);
  select count(*) into n from public.talent_profiles;
  perform pg_temp.check(n = 0, 'a founder cannot read talent rows directly');
  select count(*) into n from public.talent_directory() where user_id in (tal, tal2);
  perform pg_temp.check(n = 1, 'founder sees open talent only, not paused');

  -- The company posts roles.
  insert into public.equity_roles (company_id, title, description, category, compensation_type, equity_min, equity_max, vesting_note, hours_per_week, hidden_at)
  values (cid, 'CTO co-founder', 'Build the product with us from day one.', 'engineering', 'cofounder', 5, 15, '4 years, 1 year cliff', 30, now())
  returning id into rid;
  perform pg_temp.check((select hidden_at from public.equity_roles where id = rid) is null, 'company cannot pre-hide its role');
  insert into public.equity_roles (company_id, title, description, category, compensation_type, revenue_share_pct)
  values (cid, 'Sales lead', 'Close deals for a share of revenue.', 'sales', 'revenue_share', 10)
  returning id into rid2;
  failed := false;
  begin insert into public.equity_roles (company_id, title, description, category, compensation_type) values (cid2, 'Steal', 'Posting for someone else.', 'sales', 'equity');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot post a role for another company');
  failed := false;
  begin update public.equity_roles set equity_min = 20, equity_max = 5 where id = rid;
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'equity min above max rejected');

  perform pg_temp.as_anon();
  select count(*) into n from public.equity_roles where id in (rid, rid2);
  perform pg_temp.check(n = 2, 'visitors see open roles');
  perform pg_temp.as_uid(founder2);
  update public.equity_roles set title = 'Hacked' where id = rid;
  perform pg_temp.check((select title from public.equity_roles where id = rid) = 'CTO co-founder', 'another founder cannot edit the role');

  -- Talent applies; the company sees their contact details at once.
  perform pg_temp.as_uid(tal);
  st := public.apply_to_equity_role(rid, 'I would love to build this.');
  perform pg_temp.check(st = 'pending', 'application pending');
  st := public.apply_to_equity_role(rid, 'again');
  perform pg_temp.check(st = 'pending' and (select count(*) from public.talent_connections where talent_id = tal) = 1, 'applying twice keeps one row');
  select contact_email into em from public.my_talent_connections() where role_id = rid;
  perform pg_temp.check(em is null, 'talent does not see company contact before acceptance');

  perform pg_temp.as_admin();
  perform pg_temp.check(exists (select 1 from public.notifications where user_id = founder and kind = 'talent_application'), 'company owner notified of application');

  perform pg_temp.as_uid(founder2);
  select count(*) into n from public.talent_connections;
  perform pg_temp.check(n = 0, 'another company sees no connections');
  select count(*) into n from public.my_company_talent_connections();
  perform pg_temp.check(n = 0, 'another company gets nothing from my_company_talent_connections');

  perform pg_temp.as_uid(founder);
  select id, contact_email into xid, em from public.my_company_talent_connections() where talent_id = tal and role_id = rid;
  perform pg_temp.check(em = 'talent-one@example.invalid', 'company sees applicant contact');

  -- Only the receiving side decides; a stranger cannot.
  perform pg_temp.as_uid(founder2);
  failed := false;
  begin perform public.respond_talent_connection(xid, 'accepted');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'another company cannot accept');
  perform pg_temp.as_uid(tal);
  failed := false;
  begin perform public.respond_talent_connection(xid, 'accepted');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'applicant cannot accept their own application');

  perform pg_temp.as_uid(founder);
  perform public.respond_talent_connection(xid, 'accepted');
  perform pg_temp.as_uid(tal);
  select contact_email into em from public.my_talent_connections() where id = xid;
  perform pg_temp.check(em = 'talent-company@example.invalid', 'talent sees company contact after acceptance');
  perform pg_temp.as_admin();
  perform pg_temp.check(exists (select 1 from public.notifications where user_id = tal and kind = 'talent_application_accepted'), 'talent notified of acceptance');

  -- Company reaches out; the person's contact stays hidden until they accept.
  perform pg_temp.as_uid(founder);
  st := public.express_talent_interest(tal, rid2, 'Interested in sales?');
  perform pg_temp.check(st = 'pending', 'interest pending');
  select id, contact_email into xid, em from public.my_company_talent_connections() where talent_id = tal and role_id = rid2;
  perform pg_temp.check(em is null, 'company does not see contact before talent accepts');
  failed := false;
  begin perform public.express_talent_interest(tal2, null, 'hi');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot reach out to a paused profile');
  failed := false;
  begin perform public.express_talent_interest(tal, gen_random_uuid(), 'x');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'unknown role rejected');

  perform pg_temp.as_uid(tal);
  select contact_email into em from public.my_talent_connections() where id = xid;
  perform pg_temp.check(em = 'talent-company@example.invalid', 'talent sees contact of a company that reached out');
  -- Applying to a role the company already asked about counts as yes.
  st := public.apply_to_equity_role(rid2, null);
  perform pg_temp.check(st = 'accepted', 'applying after company interest accepts it');
  perform pg_temp.as_uid(founder);
  select contact_email into em from public.my_company_talent_connections() where id = xid;
  perform pg_temp.check(em = 'talent-one@example.invalid', 'company sees contact after talent accepts');

  -- Decline and withdraw.
  perform pg_temp.as_uid(founder);
  st := public.express_talent_interest(tal, null, 'General chat?');
  select id into xid from public.talent_connections where company_id = cid and talent_id = tal and role_id is null;
  failed := false;
  begin perform public.respond_talent_connection(xid, 'declined');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'company cannot decline its own outreach');
  perform public.respond_talent_connection(xid, 'withdrawn');
  perform pg_temp.check((select status from public.talent_connections where id = xid) = 'withdrawn', 'company withdraws its outreach');
  st := public.express_talent_interest(tal, null, 'Try again');
  perform pg_temp.check(st = 'pending', 'can reach out again after withdrawing');
  perform pg_temp.as_uid(tal);
  perform public.respond_talent_connection(xid, 'declined');
  perform pg_temp.as_uid(founder);
  failed := false;
  begin perform public.express_talent_interest(tal, null, 'Please?');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot ask again soon after a decline');

  -- Writes only through the functions.
  failed := false;
  begin insert into public.talent_connections (company_id, talent_id, initiated_by, status) values (cid, tal2, 'company', 'accepted');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'no direct writes to connections');

  -- The platform team hides a role and a profile.
  perform pg_temp.as_uid(founder);
  failed := false;
  begin perform public.operator_set_talent_hidden('role', rid, true, 'x');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'founder cannot call the hide function');
  perform pg_temp.as_uid(op);
  select count(*) into n from public.talent_profiles where user_id in (tal, tal2);
  perform pg_temp.check(n = 2, 'operator sees all talent');
  perform public.operator_set_talent_hidden('role', rid, true, 'Looks like spam');
  perform public.operator_set_talent_hidden('talent', tal, true, null);
  perform pg_temp.as_anon();
  perform pg_temp.check(not exists (select 1 from public.equity_roles where id = rid), 'hidden role not public');
  perform pg_temp.as_uid(founder);
  perform pg_temp.check(exists (select 1 from public.equity_roles where id = rid), 'owner still sees their hidden role');
  update public.equity_roles set hidden_at = null where id = rid;
  perform pg_temp.check((select hidden_at from public.equity_roles where id = rid) is not null, 'owner cannot unhide their role');
  perform pg_temp.check(not exists (select 1 from public.talent_directory() where user_id = tal), 'hidden talent not in directory');
  perform pg_temp.as_uid(tal);
  update public.talent_profiles set hidden_at = null where user_id = tal;
  perform pg_temp.check((select hidden_at from public.talent_profiles where user_id = tal) is not null, 'talent cannot unhide themselves');
  failed := false;
  begin perform public.apply_to_equity_role(rid2, null);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'hidden talent cannot apply');

  -- Closing a role takes it off the board and stamps closed_at.
  perform pg_temp.as_uid(founder);
  update public.equity_roles set status = 'closed' where id = rid2;
  perform pg_temp.check((select closed_at from public.equity_roles where id = rid2) is not null, 'closed_at set');
  perform pg_temp.as_anon();
  perform pg_temp.check(not exists (select 1 from public.equity_roles where id = rid2), 'closed role not public');

  -- A hidden (not public) company's roles are not public.
  perform pg_temp.as_admin();
  insert into public.equity_roles (company_id, title, description, category, compensation_type) values (cid2, 'Designer', 'Design our app for equity.', 'design', 'equity')
  returning id into rid;
  update public.talent_profiles set is_open = true where user_id = tal2;
  perform pg_temp.as_uid(founder);
  failed := false;
  begin perform public.express_talent_interest(tal2, rid, 'x');
  exception when others then failed := sqlerrm = 'role not found'; end;
  perform pg_temp.check(failed, 'cannot reach out with another company''s role');
  perform pg_temp.as_admin();
  update public.companies set is_public = false where id = cid2;
  perform pg_temp.as_anon();
  perform pg_temp.check(not exists (select 1 from public.equity_roles where company_id = cid2), 'roles of a non-public company hidden');

  -- Export includes the talent data.
  perform pg_temp.as_uid(tal);
  perform pg_temp.check(public.export_my_data() ? 'talent_profile' and jsonb_array_length(public.export_my_data() -> 'talent_connections') >= 2, 'export has talent data');
  perform pg_temp.as_uid(founder);
  perform pg_temp.check(jsonb_array_length(public.export_my_data() -> 'equity_roles') = 2, 'export has company roles');

  -- Deleting the account removes the talent profile and its connections.
  perform pg_temp.as_admin();
  delete from auth.users where id = tal;
  perform pg_temp.check(not exists (select 1 from public.talent_connections where talent_id = tal), 'connections removed with the account');
end $$;

rollback;
