-- Helper functions, integrity triggers, and the triggers that enqueue matching jobs.

-- The background worker authenticates with a secret header whose SHA-256 is stored in
-- private.app_settings. A service-role key works too (it bypasses RLS entirely).
create or replace function private.is_worker() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select encode(sha256(convert_to(h, 'UTF8')), 'hex')
       from (select nullif(current_setting('request.headers', true), '')::json ->> 'x-worker-secret' as h) s
      where h is not null and length(h) >= 32)
    = (select value from private.app_settings where key = 'worker_secret_sha256'),
    false)
  or coalesce(current_setting('request.jwt.claims', true)::json ->> 'role', '') = 'service_role';
$$;

create or replace function private.is_operator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'operator');
$$;

create or replace function private.my_company_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.companies where owner_id = auth.uid();
$$;

grant usage on schema private to anon, authenticated, service_role;
grant execute on function private.is_worker(), private.is_operator(), private.my_company_id() to anon, authenticated, service_role;

create or replace function private.slugify(input text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(trim(both '-' from regexp_replace(lower(coalesce(input, '')), '[^a-z0-9]+', '-', 'g')), ''), 'item');
$$;

create or replace function private.unique_slug(base text, tbl text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare candidate text := left(private.slugify(base), 60); taken boolean;
begin
  loop
    execute format('select exists (select 1 from public.%I where slug = $1)', tbl) into taken using candidate;
    exit when not taken;
    candidate := left(private.slugify(base), 54) || '-' || substr(md5(random()::text), 1, 5);
  end loop;
  return candidate;
end $$;

-- Profile completeness. Mirrors src/lib/completeness.ts: one_liner, customer_description,
-- needs and what_we_offer are worth double. Below 60 a company does not enter matching.
create or replace function private.company_completeness(c public.companies) returns int
language sql immutable set search_path = '' as $$
  select round(100.0 * (
      (case when coalesce(btrim(c.company_name), '') <> '' then 1 else 0 end)
    + (case when coalesce(c.logo_url, '') <> '' then 1 else 0 end)
    + (case when coalesce(c.website, '') <> '' then 1 else 0 end)
    + (case when coalesce(c.country, '') <> '' then 1 else 0 end)
    + (case when coalesce(btrim(c.city), '') <> '' then 1 else 0 end)
    + (case when c.founded_year is not null then 1 else 0 end)
    + (case when c.legal_status is not null then 1 else 0 end)
    + (case when c.team_size is not null then 1 else 0 end)
    + (case when coalesce(btrim(c.one_liner), '') <> '' then 2 else 0 end)
    + (case when cardinality(c.sectors) > 0 then 1 else 0 end)
    + (case when cardinality(c.business_model) > 0 then 1 else 0 end)
    + (case when c.stage is not null then 1 else 0 end)
    + (case when coalesce(btrim(c.customer_description), '') <> '' then 2 else 0 end)
    + (case when cardinality(c.target_markets) > 0 then 1 else 0 end)
    + (case when c.revenue_status is not null then 1 else 0 end)
    + (case when c.funding_raised is not null then 1 else 0 end)
    + (case when cardinality(c.needs) > 0 then 2 else 0 end)
    + (case when coalesce(btrim(c.needs_detail), '') <> '' then 1 else 0 end)
    + (case when coalesce(btrim(c.what_we_offer), '') <> '' then 2 else 0 end)
    + (case when cardinality(c.languages) > 0 then 1 else 0 end)
    + (case when coalesce(btrim(c.founder_name), '') <> '' then 1 else 0 end)
    + (case when coalesce(btrim(c.founder_role), '') <> '' then 1 else 0 end)
    + (case when coalesce(btrim(c.contact_email), '') <> '' then 1 else 0 end)
  ) / 27.0)::int;
$$;

create or replace function private.enqueue(p_kind text, p_payload jsonb, p_delay interval default '0 seconds')
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Coalesce duplicates: an identical job still waiting in the queue is enough.
  if not exists (select 1 from public.job_queue where kind = p_kind and payload = p_payload and status = 'queued') then
    insert into public.job_queue (kind, payload, run_after) values (p_kind, p_payload, now() + p_delay);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, locale)
  values (new.id, new.email, case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'ar' end)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.sync_profile_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function private.sync_profile_email();

-- Role is granted manually in the database; nobody can promote themselves.
-- Runs as the caller (security invoker) so current_user tells a founder's request apart
-- from internal writes made by security-definer functions.
create or replace function private.protect_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.role is distinct from old.role or new.is_seed is distinct from old.is_seed or new.id <> old.id then
    if current_user in ('anon', 'authenticated') and not private.is_worker() then
      raise exception 'profiles.role can only be changed by the platform team';
    end if;
  end if;
  return new;
end $$;

create trigger protect_profile before update on public.profiles
  for each row execute function private.protect_profile();

-- ---------------------------------------------------------------------------
-- companies
-- ---------------------------------------------------------------------------
-- Runs as the caller (security invoker) so current_user tells a founder's request apart
-- from internal writes made by security-definer functions.
create or replace function private.companies_before_write() returns trigger
language plpgsql set search_path = '' as $$
declare bad text[];
begin
  if tg_op = 'INSERT' then
    new.slug := private.unique_slug(new.company_name, 'companies');
    if current_user in ('anon', 'authenticated') and not private.is_worker() then
      new.status := 'active';
      new.matching_enabled_at := null;
    end if;
  else
    new.slug := old.slug;
    new.owner_id := old.owner_id;
    new.created_at := old.created_at;
    if current_user in ('anon', 'authenticated') and not private.is_worker() then
      new.status := old.status;
      new.matching_enabled_at := old.matching_enabled_at;
    end if;
  end if;

  select array_agg(s) into bad from unnest(new.sectors) s where not exists (select 1 from public.sectors where slug = s);
  if bad is not null then raise exception 'unknown sector: %', array_to_string(bad, ', '); end if;
  if exists (select 1 from unnest(new.target_markets) m where m !~ '^[A-Z]{2}$') then
    raise exception 'target_markets must be ISO 3166-1 alpha-2 codes';
  end if;
  if new.founded_year is not null and (new.founded_year < 2000 or new.founded_year > extract(year from now())::int) then
    raise exception 'founded_year must be between 2000 and the current year';
  end if;

  new.website := nullif(btrim(new.website), '');
  new.city := nullif(btrim(new.city), '');
  new.needs_detail := nullif(btrim(new.needs_detail), '');
  new.what_we_offer := nullif(btrim(new.what_we_offer), '');
  new.phone := nullif(btrim(new.phone), '');
  if new.legal_status <> 'registered' then new.registration_country := null; end if;
  new.completeness := private.company_completeness(new);
  new.updated_at := now();
  return new;
end $$;

create trigger companies_before_write before insert or update on public.companies
  for each row execute function private.companies_before_write();

-- Matching triggers. All runs are queued jobs, never inline in the request.
create or replace function private.companies_after_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare key_change boolean := false;
begin
  if tg_op = 'INSERT' then
    perform private.enqueue('welcome_email', jsonb_build_object('user_id', new.owner_id));
  end if;

  if new.status = 'active' and new.completeness >= 60 then
    if new.matching_enabled_at is null then
      update public.companies set matching_enabled_at = now() where id = new.id;
      perform private.enqueue('match_company', jsonb_build_object('company_id', new.id), '30 seconds');
    elsif tg_op = 'UPDATE' then
      key_change := new.sectors is distinct from old.sectors or new.stage is distinct from old.stage
        or new.needs is distinct from old.needs or new.country is distinct from old.country
        or new.one_liner is distinct from old.one_liner or (old.completeness < 60);
      if key_change then
        perform private.enqueue('match_company', jsonb_build_object('company_id', new.id), '2 minutes');
      end if;
    end if;
  end if;

  if new.status = 'active' and new.completeness >= 70 and new.consent_company_matches then
    if tg_op = 'INSERT' or not old.consent_company_matches or old.completeness < 70
       or new.what_we_offer is distinct from old.what_we_offer or new.needs is distinct from old.needs
       or new.one_liner is distinct from old.one_liner or new.sectors is distinct from old.sectors then
      perform private.enqueue('match_company_pairs', jsonb_build_object('company_id', new.id), '2 minutes');
    end if;
  end if;
  return null;
end $$;

create trigger companies_after_write after insert or update on public.companies
  for each row execute function private.companies_after_write();

-- ---------------------------------------------------------------------------
-- opportunities
-- ---------------------------------------------------------------------------
-- Runs as the caller (security invoker) so current_user tells a founder's request apart
-- from internal writes made by security-definer functions.
create or replace function private.opportunities_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.slug := private.unique_slug(coalesce(nullif(new.title_en, ''), new.organizer_name || ' ' || new.type::text), 'opportunities');
    if new.created_by is null then new.created_by := auth.uid(); end if;
  else
    new.slug := old.slug;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;

  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    if new.deadline <= current_date then
      raise exception 'deadline must be in the future at publish time';
    end if;
    new.published_at := now();
  end if;
  if new.status = 'closed' and (tg_op = 'INSERT' or old.status <> 'closed') then
    new.closed_at := now();
  end if;
  if new.location_type = 'online' then
    new.location_country := null;
    new.location_city := null;
  end if;
  if not new.takes_equity then new.equity_percentage := null; end if;
  -- Empty arrays would mean "nothing qualifies"; null is the only way to say "no restriction".
  if cardinality(new.eligible_sectors) = 0 then new.eligible_sectors := null; end if;
  if cardinality(new.eligible_stages) = 0 then new.eligible_stages := null; end if;
  if cardinality(new.eligible_countries) = 0 then new.eligible_countries := null; end if;
  if cardinality(new.eligible_business_models) = 0 then new.eligible_business_models := null; end if;
  if cardinality(new.required_languages) = 0 then new.required_languages := null; end if;
  new.updated_at := now();
  return new;
end $$;

create trigger opportunities_before_write before insert or update on public.opportunities
  for each row execute function private.opportunities_before_write();

create or replace function private.opportunities_after_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Every write is audited (operators by user id, the nightly job with a null actor).
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(),
          case when tg_op = 'DELETE' then 'delete'
               when tg_op = 'INSERT' then 'create'
               when new.status is distinct from old.status then 'status:' || new.status::text
               else 'update' end,
          'opportunity',
          coalesce(new.id, old.id),
          case when tg_op = 'DELETE' then jsonb_build_object('slug', old.slug, 'title_ar', old.title_ar)
               else jsonb_build_object('slug', new.slug, 'status', new.status) end);

  if tg_op <> 'DELETE' and new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    perform private.enqueue('match_opportunity', jsonb_build_object('opportunity_id', new.id));
  end if;
  return null;
end $$;

create trigger opportunities_after_write after insert or update or delete on public.opportunities
  for each row execute function private.opportunities_after_write();

-- ---------------------------------------------------------------------------
-- Atomic helpers the worker calls through RPC (all require the worker secret)
-- ---------------------------------------------------------------------------

-- Claim jobs with SKIP LOCKED so two concurrent worker invocations never take the same job.
create or replace function public.worker_claim_jobs(p_limit int default 5)
returns setof public.job_queue language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  -- Recover jobs whose worker died mid-run.
  update public.job_queue set status = 'queued', run_after = now()
   where status = 'running' and started_at < now() - interval '10 minutes' and attempts < 3;
  update public.job_queue set status = 'failed', finished_at = now(), last_error = coalesce(last_error, 'timed out')
   where status = 'running' and started_at < now() - interval '10 minutes' and attempts >= 3;

  return query
  update public.job_queue j set status = 'running', attempts = j.attempts + 1, started_at = now()
   where j.id in (select id from public.job_queue
                   where status = 'queued' and run_after <= now()
                   order by run_after, id limit p_limit for update skip locked)
  returning j.*;
end $$;

create or replace function public.worker_finish_job(p_id bigint, p_ok boolean, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  update public.job_queue
     set status = case when p_ok then 'done' when attempts >= 3 then 'failed' else 'queued' end,
         run_after = case when p_ok then run_after else now() + (attempts * interval '2 minutes') end,
         finished_at = case when p_ok or attempts >= 3 then now() else null end,
         last_error = p_error
   where id = p_id;
end $$;

create or replace function public.worker_enqueue(p_kind text, p_payload jsonb, p_delay_seconds int default 0)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_worker() and not private.is_operator() then raise exception 'forbidden'; end if;
  perform private.enqueue(p_kind, p_payload, make_interval(secs => p_delay_seconds));
end $$;

-- Global email cap, enforced at the point of sending: at most N non-auth emails per founder
-- in any 7-day window. A per-user advisory lock makes two concurrent jobs see each other.
create or replace function public.worker_reserve_email(p_user uuid, p_template text, p_subject text, p_to text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cap int; used int; prof public.profiles; log_id uuid;
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('email:' || p_user::text));
  select * into prof from public.profiles where id = p_user;
  if prof.id is null then return null; end if;
  if prof.marketing_unsubscribed_at is not null and p_template <> 'welcome' then
    insert into public.email_log (user_id, to_email, template, subject, status, error)
    values (p_user, p_to, p_template, p_subject, 'skipped', 'unsubscribed');
    return null;
  end if;
  cap := least(3, prof.email_cap_per_week);
  select count(*) into used from public.email_log
   where user_id = p_user and status in ('reserved','sent','delivered','opened') and sent_at > now() - interval '7 days';
  if used >= cap then
    insert into public.email_log (user_id, to_email, template, subject, status, error)
    values (p_user, p_to, p_template, p_subject, 'capped', format('%s emails already in the last 7 days', used));
    return null;
  end if;
  insert into public.email_log (user_id, to_email, template, subject, status)
  values (p_user, p_to, p_template, p_subject, 'reserved') returning id into log_id;
  return log_id;
end $$;

-- Rate limiting by IP and by user (fixed one-hour windows).
create or replace function public.worker_rate_limit(p_bucket text, p_key text, p_max int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare w timestamptz := date_trunc('hour', now()); n int;
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  insert into private.rate_limits (bucket, key, window_start, hits) values (p_bucket, p_key, w, 1)
  on conflict (bucket, key, window_start) do update set hits = private.rate_limits.hits + 1
  returning hits into n;
  delete from private.rate_limits where window_start < now() - interval '1 day';
  return n <= p_max;
end $$;

create or replace function public.worker_unsubscribe(p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  update public.profiles set marketing_unsubscribed_at = coalesce(marketing_unsubscribed_at, now()) where id = p_user;
  return found;
end $$;

revoke execute on function public.worker_claim_jobs(int), public.worker_finish_job(bigint, boolean, text),
  public.worker_enqueue(text, jsonb, int), public.worker_reserve_email(uuid, text, text, text),
  public.worker_rate_limit(text, text, int), public.worker_unsubscribe(uuid) from public;
grant execute on function public.worker_claim_jobs(int), public.worker_finish_job(bigint, boolean, text),
  public.worker_enqueue(text, jsonb, int), public.worker_reserve_email(uuid, text, text, text),
  public.worker_rate_limit(text, text, int), public.worker_unsubscribe(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Founder actions
-- ---------------------------------------------------------------------------
create or replace function public.match_action(p_match uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.matches; mine uuid := private.my_company_id();
begin
  select * into m from public.matches where id = p_match;
  if m.id is null or mine is null or not (m.company_id = mine or m.other_company_id = mine)
     or m.state = 'suppressed' or not m.passed_gate then
    raise exception 'not found';
  end if;
  if p_action = 'view' then
    update public.matches set viewed_at = coalesce(viewed_at, now()),
      state = case when state in ('sent','generated') then 'viewed' else state end where id = p_match;
  elsif p_action = 'save' then
    update public.matches set state = 'saved' where id = p_match;
    if m.kind = 'opportunity' then
      insert into public.saved_opportunities (company_id, opportunity_id) values (mine, m.opportunity_id) on conflict do nothing;
    end if;
  elsif p_action = 'dismiss' then
    update public.matches set state = 'dismissed' where id = p_match;
  elsif p_action in ('useful', 'not_useful') then
    update public.matches set feedback = p_action where id = p_match;
  else
    raise exception 'unknown action';
  end if;
end $$;

create or replace function public.mark_notifications_read(p_id uuid default null)
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_id is null or id = p_id);
$$;

-- Contact email is shown only to signed-in viewers, and only when the company allows it.
create or replace function public.company_contact(p_slug text)
returns text language sql stable security definer set search_path = '' as $$
  select contact_email from public.companies
   where slug = p_slug and is_public and allow_contact and status = 'active' and auth.uid() is not null;
$$;

-- Account deletion: remove the company and the login, anonymise match and email history.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select id into cid from public.companies where owner_id = uid;
  update public.email_log set user_id = null, to_email = null where user_id = uid;
  if cid is not null then
    update public.matches set company_id = null, anonymized_at = now(), feedback = feedback where company_id = cid;
    update public.matches set other_company_id = null, anonymized_at = now() where other_company_id = cid;
    delete from public.companies where id = cid;
  end if;
  delete from auth.users where id = uid;
end $$;

create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'company', (select to_jsonb(c) - 'owner_id' from public.companies c where c.owner_id = auth.uid()),
    'saved_opportunities', (select coalesce(jsonb_agg(jsonb_build_object('opportunity', o.slug, 'saved_at', s.created_at)), '[]')
       from public.saved_opportunities s join public.opportunities o on o.id = s.opportunity_id
      where s.company_id = private.my_company_id()),
    'matches', (select coalesce(jsonb_agg(jsonb_build_object('kind', m.kind, 'score', m.ai_score, 'reason_ar', m.ai_reason_ar,
        'reason_en', m.ai_reason_en, 'state', m.state, 'feedback', m.feedback, 'created_at', m.created_at)), '[]')
       from public.matches m where (m.company_id = private.my_company_id() or m.other_company_id = private.my_company_id())
        and m.passed_gate and m.state <> 'suppressed'),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('title', n.title_ar, 'body', n.body_ar, 'created_at', n.created_at)), '[]')
       from public.notifications n where n.user_id = auth.uid())
  );
$$;

create or replace function public.operator_rerun_matching(p_opportunity uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.opportunities where id = p_opportunity and status = 'published') then
    raise exception 'only published opportunities can be matched';
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'rerun_matching', 'opportunity', p_opportunity);
  perform private.enqueue('match_opportunity', jsonb_build_object('opportunity_id', p_opportunity, 'rerun', true));
end $$;

revoke execute on function public.match_action(uuid, text), public.mark_notifications_read(uuid),
  public.delete_my_account(), public.export_my_data(), public.operator_rerun_matching(uuid) from public, anon;
grant execute on function public.match_action(uuid, text), public.mark_notifications_read(uuid),
  public.delete_my_account(), public.export_my_data(), public.operator_rerun_matching(uuid) to authenticated;
grant execute on function public.company_contact(text) to anon, authenticated;
