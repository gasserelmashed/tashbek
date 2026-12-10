-- One shared AI request schedule for every worker invocation. Overlapping runs each pacing on their
-- own would together exceed a provider limit such as the AI Gateway free tier's 5 requests per minute.
create table if not exists private.ai_rate (id int primary key, next_slot timestamptz not null default now());
insert into private.ai_rate (id) values (1) on conflict do nothing;

-- Reserve the next slot. Returns milliseconds to wait before calling, or -1 if that is beyond p_max_wait_ms.
create or replace function public.worker_ai_slot(p_interval_ms integer, p_max_wait_ms integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare slot timestamptz;
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  select greatest(next_slot, now()) into slot from private.ai_rate where id = 1 for update;
  if slot > now() + make_interval(secs => p_max_wait_ms / 1000.0) then return -1; end if;
  update private.ai_rate set next_slot = slot + make_interval(secs => p_interval_ms / 1000.0) where id = 1;
  return greatest(0, (extract(epoch from slot - now()) * 1000)::int);
end $$;

-- After a 429, hold every caller back for the provider's Retry-After.
create or replace function public.worker_ai_backoff(p_seconds integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  update private.ai_rate set next_slot = greatest(next_slot, now() + make_interval(secs => p_seconds)) where id = 1;
end $$;
