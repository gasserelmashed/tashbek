-- Checks for investor accounts and company-controlled access (migration 0016). Runs in a transaction
-- and rolls back; every fixture is created here. Run with: psql "$DATABASE_URL" -f supabase/tests/investor_accounts.sql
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
  if not coalesce(p_ok, false) then raise exception 'investor accounts check failed: %', p_name; end if;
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
  values (p_owner, p_name, 'EG', 'not_registered', '1', 'test one liner for the investor account checks', array[(select slug from public.sectors order by slug limit 1)],
    array['saas'], 'idea', 'test customers for the investor account checks', array['EG'], '10k_100k', '50k_250k', array['funding'], array['ar'],
    'Test', 'CEO', 'inv-acc-company@example.invalid', now())
  returning id into v;
  return v;
end $$;

do $$
declare
  op uuid; founder uuid; founder2 uuid; inv uuid; inv2 uuid; pending_inv uuid;
  cid uuid; cid2 uuid; req uuid; n int; failed boolean; st public.investor_access_status; j jsonb; sector text;
begin
  select slug into sector from public.sectors order by slug limit 1;
  perform pg_temp.as_admin();
  op := pg_temp.user('inv-acc-op@example.invalid', 'operator');
  founder := pg_temp.user('inv-acc-founder@example.invalid');
  founder2 := pg_temp.user('inv-acc-founder2@example.invalid');
  inv := pg_temp.user('inv-acc-investor@example.invalid');
  inv2 := pg_temp.user('inv-acc-investor2@example.invalid');
  pending_inv := pg_temp.user('inv-acc-pending@example.invalid');
  cid := pg_temp.company(founder, 'Investor Access Test Co');
  cid2 := pg_temp.company(founder2, 'Investor Access Test Co Two');
  insert into public.company_investor_profiles (company_id, currency, mrr, total_raised) values (cid, 'USD', 5000, 100000);
  insert into public.company_investor_profiles (company_id, currency, mrr) values (cid2, 'USD', 700);

  -- Signing up as an investor: the profile always starts pending, whatever the browser sends.
  perform pg_temp.as_uid(inv);
  insert into public.investor_profiles (user_id, display_name, kind, country, contact_email, status, sectors, geographies, rounds, ticket_min, ticket_max)
  values (inv, 'Test Angel', 'angel', 'EG', 'inv-acc-investor@example.invalid', 'approved', array[sector], array['EG','SA'], array['pre_seed','seed'], 10000, 50000);
  perform pg_temp.check((select status from public.investor_profiles where user_id = inv) = 'pending', 'new investor starts pending');
  update public.investor_profiles set status = 'approved', reviewed_at = now() where user_id = inv;
  perform pg_temp.check((select status from public.investor_profiles where user_id = inv) = 'pending', 'investor cannot approve themselves');
  failed := false;
  begin insert into public.investor_profiles (user_id, display_name, kind, country, contact_email) values (inv2, 'X Y', 'vc', 'EG', 'x@example.invalid');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot create a profile for another account');
  failed := false;
  begin update public.investor_profiles set sectors = array['no-such-sector'] where user_id = inv;
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'unknown sector rejected');
  failed := false;
  begin update public.investor_profiles set ticket_min = 10, ticket_max = 5 where user_id = inv;
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'ticket min above max rejected');

  -- A pending investor cannot ask for data.
  failed := false;
  begin perform public.request_investor_access(cid, 'hi');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'pending investor cannot request access');

  -- Only operators decide.
  failed := false;
  begin perform public.decide_investor_application(inv, 'approved', null);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'investor cannot call the decision function');

  perform pg_temp.as_uid(inv2);
  insert into public.investor_profiles (user_id, display_name, kind, country, contact_email) values (inv2, 'Test VC', 'vc', 'AE', 'inv-acc-investor2@example.invalid');
  select count(*) into n from public.investor_profiles;
  perform pg_temp.check(n = 1, 'an investor sees only their own profile');
  perform pg_temp.as_uid(pending_inv);
  insert into public.investor_profiles (user_id, display_name, kind, country, contact_email) values (pending_inv, 'Pending Person', 'angel', 'EG', 'inv-acc-pending@example.invalid');

  perform pg_temp.as_uid(founder);
  select count(*) into n from public.investor_profiles;
  perform pg_temp.check(n = 0, 'a founder cannot list investors');

  perform pg_temp.as_uid(op);
  select count(*) into n from public.investor_profiles where user_id in (inv, inv2, pending_inv);
  perform pg_temp.check(n = 3, 'operator sees investor applications');
  perform pg_temp.check(exists (select 1 from public.notifications where user_id = op and kind = 'investor_application'), 'operator notified of new investor');
  perform public.decide_investor_application(inv, 'approved', null);
  perform public.decide_investor_application(inv2, 'approved', null);
  perform pg_temp.check((select status from public.investor_profiles where user_id = inv) = 'approved', 'operator approves');

  -- Anonymous visitors see nothing.
  perform pg_temp.as_anon();
  failed := false;
  begin select count(*) into n from public.investor_profiles; exception when others then failed := true; end;
  perform pg_temp.check(failed or n = 0, 'anon cannot read investor profiles');
  failed := false;
  begin select count(*) into n from public.investor_access_requests; exception when others then failed := true; end;
  perform pg_temp.check(failed or n = 0, 'anon cannot read access requests');
  failed := false;
  begin perform public.request_investor_access(cid, null); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'anon cannot request access');
  failed := false;
  begin select count(*) into n from public.company_investor_profiles; exception when others then failed := true; end;
  perform pg_temp.check(failed or n = 0, 'anon cannot read company investor data');

  -- Verified investor, before asking: nothing visible.
  perform pg_temp.as_uid(inv);
  select count(*) into n from public.company_investor_profiles where company_id = cid;
  perform pg_temp.check(n = 0, 'verified investor sees nothing before the company agrees');
  select count(*) into n from public.investor_company_summary(cid);
  perform pg_temp.check(n = 0, 'no summary before the company agrees');
  failed := false;
  begin insert into public.investor_access_requests (company_id, investor_id, status) values (cid, inv, 'approved');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'investor cannot write a request row directly');

  st := public.request_investor_access(cid, 'We invest in pre-seed SaaS in Egypt.');
  perform pg_temp.check(st = 'pending', 'request created');
  st := public.request_investor_access(cid, 'again');
  perform pg_temp.check(st = 'pending', 'asking twice is harmless');
  select count(*) into n from public.investor_access_requests where investor_id = inv;
  perform pg_temp.check(n = 1, 'one request per company');
  select count(*) into n from public.company_investor_profiles where company_id = cid;
  perform pg_temp.check(n = 0, 'still nothing visible while pending');
  select id into req from public.investor_access_requests where company_id = cid and investor_id = inv;
  failed := false;
  begin perform public.decide_investor_access(req, 'approved'); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'investor cannot approve their own request');

  -- Other founder cannot see or decide this request.
  perform pg_temp.as_uid(founder2);
  select count(*) into n from public.my_investor_access_requests();
  perform pg_temp.check(n = 0, 'another company does not see the request');
  select count(*) into n from public.investor_access_requests;
  perform pg_temp.check(n = 0, 'another company cannot read request rows');
  failed := false;
  begin perform public.decide_investor_access(req, 'approved'); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'another company cannot approve');
  failed := false;
  begin perform public.request_investor_access(cid, null); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'a founder who is not an investor cannot request');

  -- The owner sees who asked, and approves.
  perform pg_temp.as_uid(founder);
  perform pg_temp.check(exists (select 1 from public.notifications where user_id = founder and kind = 'investor_access_request'), 'owner notified');
  select count(*) into n from public.my_investor_access_requests() where display_name = 'Test Angel' and status = 'pending';
  perform pg_temp.check(n = 1, 'owner sees the requesting investor');
  perform public.decide_investor_access(req, 'approved');

  perform pg_temp.as_uid(inv);
  select count(*) into n from public.company_investor_profiles where company_id = cid;
  perform pg_temp.check(n = 1, 'approved investor reads the data');
  perform pg_temp.check((select mrr from public.company_investor_profiles where company_id = cid) = 5000, 'approved investor reads the numbers');
  select count(*) into n from public.company_investor_profiles where company_id = cid2;
  perform pg_temp.check(n = 0, 'approval covers that company only');
  perform pg_temp.check((select funding_raised from public.investor_company_summary(cid)) = '50k_250k', 'summary visible after approval');
  update public.company_investor_profiles set mrr = 1 where company_id = cid;
  get diagnostics n = row_count;
  perform pg_temp.check(n = 0, 'approved investor cannot edit company data');
  perform pg_temp.check(exists (select 1 from public.notifications where user_id = inv and kind = 'investor_access_approved'), 'investor notified of approval');
  j := public.export_my_data();
  perform pg_temp.check(jsonb_array_length(j -> 'investor_access_requests') = 1 and (j -> 'investor_account' ->> 'display_name') = 'Test Angel', 'investor export');

  perform pg_temp.as_uid(inv2);
  select count(*) into n from public.company_investor_profiles where company_id = cid;
  perform pg_temp.check(n = 0, 'another verified investor without approval sees nothing');

  -- Hiding the company pauses access.
  perform pg_temp.as_admin();
  update public.companies set is_public = false where id = cid;
  perform pg_temp.as_uid(inv);
  select count(*) into n from public.company_investor_profiles where company_id = cid;
  perform pg_temp.check(n = 0, 'hidden company: no access');
  perform pg_temp.as_admin();
  update public.companies set is_public = true where id = cid;

  -- Revoking stops access, and the investor cannot ask again for 30 days.
  perform pg_temp.as_uid(founder);
  perform public.decide_investor_access(req, 'revoked');
  perform pg_temp.as_uid(inv);
  select count(*) into n from public.company_investor_profiles where company_id = cid;
  perform pg_temp.check(n = 0, 'revoked: no access');
  failed := false;
  begin perform public.request_investor_access(cid, null); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot ask again right after a revoke');
  perform pg_temp.as_uid(founder);
  failed := false;
  begin perform public.decide_investor_access(req, 'declined'); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot decline a revoked request');
  perform public.decide_investor_access(req, 'approved');
  perform pg_temp.as_uid(inv);
  select count(*) into n from public.company_investor_profiles where company_id = cid;
  perform pg_temp.check(n = 1, 'owner can approve again');

  -- Sharing with every verified investor.
  perform pg_temp.as_uid(founder2);
  update public.company_investor_profiles set share_with_verified_investors = true where company_id = cid2;
  perform pg_temp.as_uid(inv2);
  select count(*) into n from public.company_investor_profiles where company_id = cid2;
  perform pg_temp.check(n = 1, 'shared with verified investors: visible without a request');
  perform pg_temp.as_uid(pending_inv);
  select count(*) into n from public.company_investor_profiles where company_id = cid2;
  perform pg_temp.check(n = 0, 'shared data still hidden from unverified investors');
  perform pg_temp.as_uid(founder);
  select count(*) into n from public.company_investor_profiles where company_id = cid2;
  perform pg_temp.check(n = 0, 'shared data hidden from founders who are not investors');

  -- Losing verification stops access everywhere; editing after a rejection asks for review again.
  perform pg_temp.as_uid(op);
  perform public.decide_investor_application(inv, 'rejected', 'Please add your LinkedIn');
  perform pg_temp.as_uid(inv);
  select count(*) into n from public.company_investor_profiles;
  perform pg_temp.check(n = 0, 'rejected investor sees nothing');
  update public.investor_profiles set linkedin_url = 'https://linkedin.com/in/test' where user_id = inv;
  perform pg_temp.check((select status from public.investor_profiles where user_id = inv) = 'pending', 'edit after rejection goes back to review');

  -- An investor who also runs a company cannot request their own.
  perform pg_temp.as_uid(founder2);
  insert into public.investor_profiles (user_id, display_name, kind, country, contact_email) values (founder2, 'Founder Angel', 'angel', 'EG', 'inv-acc-founder2@example.invalid');
  perform pg_temp.as_uid(op);
  perform public.decide_investor_application(founder2, 'approved', null);
  perform pg_temp.as_uid(founder2);
  failed := false;
  begin perform public.request_investor_access(cid2, null); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot request your own company');
  select count(*) into n from public.company_investor_profiles where company_id = cid2;
  perform pg_temp.check(n = 1, 'owner still reads their own data');

  -- Deleting an account removes its investor profile and requests.
  perform pg_temp.as_admin();
  delete from auth.users where id = inv;
  perform pg_temp.check(not exists (select 1 from public.investor_access_requests where investor_id = inv), 'requests removed with the account');
end $$;

-- The sharing switch works for a company that has not filled in any investor data yet (upsert = insert).
do $$
declare f uuid; c uuid; v boolean;
begin
  perform pg_temp.as_admin();
  f := pg_temp.user('inv-acc-f3@example.com');
  c := pg_temp.company(f, 'Inv Acc Three');
  perform pg_temp.as_uid(f);
  insert into public.company_investor_profiles (company_id, share_with_verified_investors) values (c, true)
    on conflict (company_id) do update set share_with_verified_investors = excluded.share_with_verified_investors;
  select share_with_verified_investors into v from public.company_investor_profiles where company_id = c;
  perform pg_temp.check(v is true, 'owner can switch sharing on with no investor data yet');
  insert into public.company_investor_profiles (company_id, share_with_verified_investors) values (c, false)
    on conflict (company_id) do update set share_with_verified_investors = excluded.share_with_verified_investors;
  select share_with_verified_investors into v from public.company_investor_profiles where company_id = c;
  perform pg_temp.check(v is false, 'owner can switch sharing off again');
end $$;

rollback;
