-- Checks for public.company_investor_profiles (migration 0015). Runs in a transaction and rolls back.
-- Needs at least one company and one operator. Run with: psql "$DATABASE_URL" -f supabase/tests/investor_profile.sql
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

create or replace function pg_temp.check(p_ok boolean, p_name text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'investor profile check failed: %', p_name; end if;
  raise notice 'ok: %', p_name;
end $$;

do $$
declare
  owner_uid uuid; cid uuid; op_uid uuid; other_uid uuid; other_cid uuid; n int; failed boolean; j jsonb;
begin
  select c.owner_id, c.id into owner_uid, cid from public.companies c order by c.created_at limit 1;
  select id into op_uid from public.profiles where role = 'operator' and email not like '%.invalid' limit 1;
  if op_uid is null then select id into op_uid from public.profiles where role = 'operator' limit 1; end if;

  -- A second founder with a company of their own (fixture, rolled back).
  insert into auth.users (id, email) values (gen_random_uuid(), 'investor-test-other@example.invalid') returning id into other_uid;
  insert into public.profiles (id, email) values (other_uid, 'investor-test-other@example.invalid') on conflict (id) do nothing;
  insert into public.companies (owner_id, company_name, country, legal_status, team_size, one_liner, sectors, business_model,
    stage, customer_description, target_markets, revenue_status, funding_raised, needs, languages, founder_name, founder_role,
    contact_email, consent_privacy_at)
  select other_uid, 'Investor Test Co', 'EG', 'not_registered', '1', 'test one liner for the investor checks here', array[(select slug from public.sectors limit 1)],
    array['saas'], 'idea', 'test customers for the investor checks here', array['EG'], 'none', 'none', array['funding'], array['ar'],
    'Test', 'CEO', 'investor-test-other@example.invalid', now()
  returning id into other_cid;

  -- A company with no investor row is an ordinary company.
  perform pg_temp.check(not exists (select 1 from public.company_investor_profiles where company_id = other_cid), 'company without investor data exists');

  -- Owner writes and reads their own row.
  perform pg_temp.as_uid(owner_uid);
  insert into public.company_investor_profiles (company_id, currency, mrr, arr, founders, monthly_metrics, founders_ownership_pct, esop_pct)
  values (cid, 'USD', 1000, 12000, '[{"name":"A","role":"CEO","equity_pct":60,"full_time":true}]', '[{"month":"2026-11","revenue":1000}]', 80, 10);
  select count(*) into n from public.company_investor_profiles;
  perform pg_temp.check(n = 1, 'owner sees only their own row');
  update public.company_investor_profiles set mrr = 1500 where company_id = cid;
  get diagnostics n = row_count;
  perform pg_temp.check(n = 1, 'owner updates their row');
  j := public.export_my_data();
  perform pg_temp.check((j -> 'investor_profile' ->> 'mrr')::numeric = 1500, 'data export includes investor data');

  -- Owner cannot write another company's row.
  failed := false;
  begin
    insert into public.company_investor_profiles (company_id) values (other_cid);
  exception when insufficient_privilege or check_violation then failed := true;
  end;
  perform pg_temp.check(failed, 'owner cannot create a row for another company');

  -- Constraints.
  failed := false;
  begin update public.company_investor_profiles set investors_ownership_pct = 50 where company_id = cid;
  exception when check_violation then failed := true; end;
  perform pg_temp.check(failed, 'ownership cannot pass 100%');
  failed := false;
  begin update public.company_investor_profiles set pitch_deck_url = 'not a link' where company_id = cid;
  exception when check_violation then failed := true; end;
  perform pg_temp.check(failed, 'links must be http(s)');
  failed := false;
  begin update public.company_investor_profiles set founders = '{"name":"x"}' where company_id = cid;
  exception when check_violation then failed := true; end;
  perform pg_temp.check(failed, 'founders must be a list');
  failed := false;
  begin update public.company_investor_profiles set currency = 'XYZ' where company_id = cid;
  exception when check_violation then failed := true; end;
  perform pg_temp.check(failed, 'currency from the list only');
  update public.company_investor_profiles set company_id = other_cid where company_id = cid;
  reset role;
  perform pg_temp.check(exists (select 1 from public.company_investor_profiles where company_id = cid), 'company_id cannot be moved');

  -- Another founder sees nothing and changes nothing.
  perform pg_temp.as_uid(other_uid);
  select count(*) into n from public.company_investor_profiles;
  perform pg_temp.check(n = 0, 'other founder cannot read');
  update public.company_investor_profiles set mrr = 1 where company_id = cid;
  get diagnostics n = row_count;
  perform pg_temp.check(n = 0, 'other founder cannot update');
  delete from public.company_investor_profiles where company_id = cid;
  get diagnostics n = row_count;
  perform pg_temp.check(n = 0, 'other founder cannot delete');
  reset role;

  -- Anonymous visitors have no access at all.
  perform pg_temp.as_anon();
  failed := false;
  begin perform 1 from public.company_investor_profiles;
  exception when insufficient_privilege then failed := true; end;
  perform pg_temp.check(failed, 'anon cannot read');
  reset role;

  -- The public company view still has no financial columns.
  perform pg_temp.check(not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'public_companies'
    and column_name in ('revenue_status','funding_raised','mrr','arr','cash_in_bank')), 'public view has no financial columns');

  -- Operators read but do not edit.
  if op_uid is not null then
    perform pg_temp.as_uid(op_uid);
    select count(*) into n from public.company_investor_profiles where company_id = cid;
    perform pg_temp.check(n = 1, 'operator can read');
    update public.company_investor_profiles set mrr = 2 where company_id = cid;
    get diagnostics n = row_count;
    perform pg_temp.check(n = 0, 'operator cannot edit');
    reset role;
  end if;

  -- Deleting the company deletes its investor data.
  insert into public.company_investor_profiles (company_id) values (other_cid);
  delete from public.companies where id = other_cid;
  perform pg_temp.check(not exists (select 1 from public.company_investor_profiles where company_id = other_cid), 'cascade on company delete');
end $$;

rollback;
