-- Google's Gemini API free tier: a per-minute limit and a per-day limit, per Google Cloud project.
-- The day resets at midnight Pacific time. The worker keeps one shared count of requests per Pacific
-- day, stops calling once the day's budget is used (or Google says it is), and defers the rest of the
-- queue to the next day instead of retrying into 429s.

-- A run that stopped only because of a rate limit or a missing key is "deferred", not "failed":
-- the job resumes later and keeps what it already wrote.
alter table public.match_runs drop constraint if exists match_runs_status_check;
alter table public.match_runs add constraint match_runs_status_check check (status in ('running','done','failed','deferred'));

create table if not exists private.ai_usage (
  day date primary key,
  requests int not null default 0,
  exhausted boolean not null default false
);

create or replace function private.ai_pacific_day() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'America/Los_Angeles')::date $$;

-- Reserve the next request slot. Returns milliseconds to wait before calling; -1 if that wait is
-- beyond p_max_wait_ms; -2 if today's budget (p_daily_limit, 0 = no limit) is used up.
drop function if exists public.worker_ai_slot(integer, integer);
create or replace function public.worker_ai_slot(p_interval_ms integer, p_max_wait_ms integer, p_daily_limit integer default 0)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  slot timestamptz;
  today date := private.ai_pacific_day();
  used private.ai_usage;
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  select greatest(next_slot, now()) into slot from private.ai_rate where id = 1 for update;
  select * into used from private.ai_usage where day = today;
  if used.exhausted or (p_daily_limit > 0 and coalesce(used.requests, 0) >= p_daily_limit) then return -2; end if;
  if slot > now() + make_interval(secs => p_max_wait_ms / 1000.0) then return -1; end if;
  update private.ai_rate set next_slot = slot + make_interval(secs => p_interval_ms / 1000.0) where id = 1;
  insert into private.ai_usage (day, requests) values (today, 1)
  on conflict (day) do update set requests = private.ai_usage.requests + 1;
  return greatest(0, (extract(epoch from slot - now()) * 1000)::int);
end $$;

-- Requests left today (a large number when there is no limit); 0 once Google has said the day is used up.
create or replace function public.worker_ai_quota(p_daily_limit integer default 0)
returns integer language plpgsql security definer set search_path = '' as $$
declare used private.ai_usage;
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  select * into used from private.ai_usage where day = private.ai_pacific_day();
  if used.exhausted then return 0; end if;
  if p_daily_limit <= 0 then return 2147483647; end if;
  return greatest(p_daily_limit - coalesce(used.requests, 0), 0);
end $$;

-- Google answered 429 for the per-day quota: no more calls until the Pacific day turns over.
create or replace function public.worker_ai_exhaust_day()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  insert into private.ai_usage (day, exhausted) values (private.ai_pacific_day(), true)
  on conflict (day) do update set exhausted = true;
end $$;

revoke execute on function public.worker_ai_slot(integer, integer, integer), public.worker_ai_quota(integer),
  public.worker_ai_exhaust_day() from public;
grant execute on function public.worker_ai_slot(integer, integer, integer), public.worker_ai_quota(integer),
  public.worker_ai_exhaust_day() to anon, authenticated, service_role;
