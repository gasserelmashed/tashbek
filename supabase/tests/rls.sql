-- Row-level security tests: one check per policy. Runs inside a transaction and rolls back,
-- so it is safe against any database that has the seed data (supabase/seed.sql).
-- Run with: psql "$DATABASE_URL" -f supabase/tests/rls.sql   (or paste into the SQL editor)
-- Any failed check raises an exception naming the policy.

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
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.headers', '{}', true);
  set local role anon;
end $$;

create or replace function pg_temp.check(p_ok boolean, p_name text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'RLS check failed: %', p_name; end if;
  raise notice 'ok: %', p_name;
end $$;

-- Fixtures (as the table owner): one gated match for fawtara, one held match.
reset role;
insert into public.matches (kind, company_id, opportunity_id, ai_score, passed_gate, state, ai_reason_ar)
select 'opportunity', c.id, o.id, 5, true, 'sent', 'test' from public.companies c, public.opportunities o
 where c.contact_email = 'fawtara@seed.invalid' and o.application_url = 'https://example.org/apply/cfa'
on conflict do nothing;
insert into public.matches (kind, company_id, opportunity_id, ai_score, passed_gate, state)
select 'opportunity', c.id, o.id, 2, false, 'generated' from public.companies c, public.opportunities o
 where c.contact_email = 'fawtara@seed.invalid' and o.application_url = 'https://example.org/apply/afc'
on conflict do nothing;
insert into public.notifications (user_id, kind, title_ar, body_ar)
select owner_id, 'opportunity_match', 'test', 'test' from public.companies where contact_email = 'sayola@seed.invalid';

-- anon -------------------------------------------------------------------------------------------
select pg_temp.as_anon();
select pg_temp.check((select count(*) from public.profiles) = 0, 'profiles_select: anon sees no profiles');
select pg_temp.check((select count(*) from public.companies) = 0, 'companies_select: anon cannot read companies table');
select pg_temp.check((select count(*) from public.public_companies) = 19, 'public_companies: anon sees the 19 public companies');
select pg_temp.check((select count(*) from public.opportunities where status <> 'published') = 0, 'opportunities_select: anon sees published only');
select pg_temp.check((select count(*) from public.matches) = 0, 'matches_select: anon sees no matches');
select pg_temp.check((select count(*) from public.email_log) = 0, 'email_log_select: anon sees nothing');
select pg_temp.check((select count(*) from public.job_queue) = 0, 'job_queue_select: anon sees nothing');
select pg_temp.check((select count(*) from public.sectors) > 20, 'sectors_select: public taxonomy');
select pg_temp.check(public.company_contact('فاتورة') is null, 'company_contact: hidden from anon');
do $$ begin
  insert into public.sectors (slug, name_ar, name_en) values ('x', 'x', 'x');
  raise exception 'RLS check failed: sectors_write allowed anon';
exception when insufficient_privilege or check_violation then raise notice 'ok: sectors_write blocks anon';
end $$;

-- founder (fawtara) -----------------------------------------------------------------------------
reset role;
select pg_temp.as_user('fawtara@seed.invalid');
select pg_temp.check((select count(*) from public.profiles) = 1, 'profiles_select: own row only');
select pg_temp.check((select count(*) from public.companies) = 1, 'companies_select: own company only');
select pg_temp.check((select count(*) from public.matches) = 1, 'matches_select: only gated, own matches');
select pg_temp.check((select count(*) from public.match_runs) = 0, 'match_runs_select: founders see none');
select pg_temp.check((select count(*) from public.notifications) = 0, 'notifications_select: not other users''');
select pg_temp.check((select count(*) from public.saved_opportunities where company_id <> private.my_company_id()) = 0, 'saved_select: own only');
select pg_temp.check((select count(*) from public.audit_log) = 0, 'audit_log_select: founders see none');
select pg_temp.check(public.company_contact('سيولة') is not null, 'company_contact: signed-in user sees allowed contact');

update public.companies set company_name = 'hijack' where contact_email = 'sayola@seed.invalid';
reset role;
select pg_temp.check((select company_name from public.companies where contact_email = 'sayola@seed.invalid') <> 'hijack', 'companies_update: cannot edit another company');
select pg_temp.as_user('fawtara@seed.invalid');

do $$ begin
  update public.profiles set role = 'operator' where id = auth.uid();
  raise exception 'RLS check failed: protect_profile allowed self-promotion';
exception when raise_exception then
  if sqlerrm like 'RLS check failed%' then raise; end if;
  raise notice 'ok: protect_profile blocks self-promotion';
end $$;

do $$ begin
  insert into public.matches (kind, company_id, opportunity_id, ai_score, passed_gate, state)
  select 'opportunity', private.my_company_id(), id, 5, true, 'sent' from public.opportunities limit 1;
  raise exception 'RLS check failed: matches_write allowed a founder';
exception when insufficient_privilege then raise notice 'ok: matches_write blocks founders';
end $$;

do $$ begin
  insert into public.opportunities (created_by, title_ar, type, organizer_name, description_ar, application_url, deadline, location_type, benefit_types)
  values (auth.uid(), 'x', 'grant', 'xx', 'x', 'https://x.example.com', current_date + 30, 'online', array['training']);
  raise exception 'RLS check failed: opportunities_insert allowed a founder';
-- Since 0011 the opportunities trigger refuses a founder's row ("organization required") before RLS does.
exception when insufficient_privilege or raise_exception then
  if sqlerrm like 'RLS check failed%' then raise; end if;
  raise notice 'ok: opportunities_insert blocks founders';
end $$;

do $$ begin
  insert into public.notifications (user_id, kind, title_ar, body_ar) values (auth.uid(), 'x', 'x', 'x');
  raise exception 'RLS check failed: notifications_write allowed a founder';
exception when insufficient_privilege then raise notice 'ok: notifications_write blocks founders';
end $$;

do $$ begin
  perform public.worker_claim_jobs(1);
  raise exception 'RLS check failed: worker_claim_jobs allowed a founder';
exception when raise_exception then
  if sqlerrm like 'RLS check failed%' then raise; end if;
  raise notice 'ok: worker functions refuse founders';
end $$;

-- a founder cannot save into another company's list
do $$ begin
  insert into public.saved_opportunities (company_id, opportunity_id)
  select c.id, o.id from public.public_companies c, public.opportunities o where c.slug <> (select slug from public.companies limit 1) limit 1;
  raise exception 'RLS check failed: saved_insert allowed another company';
exception when insufficient_privilege then raise notice 'ok: saved_insert own company only';
end $$;

-- operator ---------------------------------------------------------------------------------------
reset role;
select pg_temp.as_user('operator@seed.invalid');
select pg_temp.check((select count(*) from public.companies) = 20, 'companies_select: operator sees all');
select pg_temp.check((select count(*) from public.opportunities) = 8, 'opportunities_select: operator sees drafts and closed');
select pg_temp.check((select count(*) from public.matches) >= 2, 'matches_select: operator sees held matches too');
select pg_temp.check((select count(*) from public.notifications) = 0, 'notifications_select: operator does not read founders'' notifications');

-- worker (x-worker-secret header) is exercised by the app; is_worker() is false without the header:
select pg_temp.check(not private.is_worker(), 'is_worker: false without the header');

reset role;
select 'ALL RLS CHECKS PASSED' as result;
rollback;
