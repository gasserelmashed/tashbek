-- Row-level security on every table. Authorization never relies on application code alone.
-- (select private.fn()) is evaluated once per statement rather than once per row.

alter table public.profiles enable row level security;
alter table public.sectors enable row level security;
alter table public.companies enable row level security;
alter table public.opportunities enable row level security;
alter table public.match_runs enable row level security;
alter table public.matches enable row level security;
alter table public.notifications enable row level security;
alter table public.saved_opportunities enable row level security;
alter table public.email_log enable row level security;
alter table public.audit_log enable row level security;
alter table public.job_queue enable row level security;
alter table public.company_drafts enable row level security;
alter table private.app_settings enable row level security;
alter table private.rate_limits enable row level security;
alter table private.scheduler_runs enable row level security;

-- profiles: own row; operators and the worker see all.
create policy profiles_select on public.profiles for select
  using (id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy profiles_update on public.profiles for update
  using (id = (select auth.uid()) or (select private.is_worker()))
  with check (id = (select auth.uid()) or (select private.is_worker()));

-- sectors: public taxonomy, extended by operators without a deploy.
create policy sectors_select on public.sectors for select using (true);
create policy sectors_write on public.sectors for all
  using ((select private.is_operator()) or (select private.is_worker()))
  with check ((select private.is_operator()) or (select private.is_worker()));

-- companies: a founder reads and writes only their own row. The public sees companies only
-- through public.public_companies, which omits contact_email, phone, needs_detail and consents.
create policy companies_select on public.companies for select
  using (owner_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy companies_insert on public.companies for insert
  with check (owner_id = (select auth.uid()) or (select private.is_worker()));
create policy companies_update on public.companies for update
  using (owner_id = (select auth.uid()) or (select private.is_worker()))
  with check (owner_id = (select auth.uid()) or (select private.is_worker()));
create policy companies_delete on public.companies for delete
  using (owner_id = (select auth.uid()) or (select private.is_worker()));

-- opportunities: anyone reads published ones; only operators write.
create policy opportunities_select on public.opportunities for select
  using (status = 'published' or (select private.is_operator()) or (select private.is_worker()));
create policy opportunities_insert on public.opportunities for insert
  with check ((select private.is_operator()) and created_by = (select auth.uid()));
create policy opportunities_update on public.opportunities for update
  using ((select private.is_operator()) or (select private.is_worker()))
  with check ((select private.is_operator()) or (select private.is_worker()));
create policy opportunities_delete on public.opportunities for delete
  using ((select private.is_operator()));

-- matches: a founder sees their own matches that passed the gate and were not suppressed.
-- Only the worker inserts or updates; founders act through public.match_action().
create policy matches_select on public.matches for select
  using (
    (state <> 'suppressed' and passed_gate
      and (company_id = (select private.my_company_id()) or other_company_id = (select private.my_company_id())))
    or (select private.is_operator()) or (select private.is_worker()));
create policy matches_write on public.matches for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

create policy match_runs_select on public.match_runs for select
  using ((select private.is_operator()) or (select private.is_worker()));
create policy match_runs_write on public.match_runs for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

-- notifications and saved opportunities: owner only.
create policy notifications_select on public.notifications for select
  using (user_id = (select auth.uid()) or (select private.is_worker()));
create policy notifications_write on public.notifications for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

create policy saved_select on public.saved_opportunities for select
  using (company_id = (select private.my_company_id()) or (select private.is_worker()));
create policy saved_insert on public.saved_opportunities for insert
  with check (company_id = (select private.my_company_id()) or (select private.is_worker()));
create policy saved_delete on public.saved_opportunities for delete
  using (company_id = (select private.my_company_id()) or (select private.is_worker()));
create policy saved_update on public.saved_opportunities for update
  using ((select private.is_worker())) with check ((select private.is_worker()));

-- email_log, audit_log, job_queue: service role (worker) and operators only.
create policy email_log_select on public.email_log for select
  using ((select private.is_operator()) or (select private.is_worker()));
create policy email_log_write on public.email_log for all
  using ((select private.is_worker())) with check ((select private.is_worker()));
create policy audit_log_select on public.audit_log for select
  using ((select private.is_operator()) or (select private.is_worker()));
create policy job_queue_select on public.job_queue for select
  using ((select private.is_operator()) or (select private.is_worker()));
create policy job_queue_write on public.job_queue for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

create policy drafts_own on public.company_drafts for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Public company view: only public, active companies and only non-sensitive columns.
-- It runs with its owner's rights (not the caller's) precisely so it can expose this subset.
create view public.public_companies with (security_invoker = false) as
  select id, slug, company_name, logo_url, website, country, city, founded_year, legal_status, team_size,
         one_liner, sectors, business_model, stage, customer_description, target_markets,
         revenue_status, funding_raised, currently_raising, needs, what_we_offer, languages,
         founder_name, founder_role, created_at, updated_at
    from public.companies
   where is_public and status = 'active';

revoke all on public.public_companies from public;
grant select on public.public_companies to anon, authenticated, service_role;

-- Nothing outside the worker functions touches the private tables.
revoke all on all tables in schema private from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Logo storage: one public bucket, 1 MB, jpg/png/webp, each user writes only under their own folder.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy logos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy logos_update on storage.objects for update to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = (select auth.uid())::text);
