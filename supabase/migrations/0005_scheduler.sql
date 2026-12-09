-- Scheduling. pg_cron ticks every minute; the tick enqueues time-based jobs in Africa/Cairo
-- time and, when work is waiting, pings the worker endpoint over pg_net with the cron secret
-- (kept in Vault, never in a migration).
--   nightly          03:00 Cairo  close expired opportunities + catch-up matching
--   deadline_reminders 10:00 Cairo daily
--   weekly_digest    Sunday 09:00 Cairo (the working week in Egypt and most of the Gulf starts Sunday)

create extension if not exists pg_net with schema extensions;

create or replace function private.cron_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  cairo timestamp := now() at time zone 'Africa/Cairo';
  site text := (select value from private.app_settings where key = 'site_url');
  secret text;
  waiting boolean;
begin
  if extract(hour from cairo) = 3 then
    insert into private.scheduler_runs (name, period_key) values ('nightly', to_char(cairo, 'YYYY-MM-DD'))
    on conflict do nothing;
    if found then perform private.enqueue('nightly', '{}'::jsonb); end if;
  end if;

  if extract(hour from cairo) = 10 then
    insert into private.scheduler_runs (name, period_key) values ('deadline_reminders', to_char(cairo, 'YYYY-MM-DD'))
    on conflict do nothing;
    if found then perform private.enqueue('deadline_reminders', '{}'::jsonb); end if;
  end if;

  if extract(dow from cairo) = 0 and extract(hour from cairo) = 9 then
    insert into private.scheduler_runs (name, period_key) values ('weekly_digest', to_char(cairo, 'IYYY-IW'))
    on conflict do nothing;
    if found then perform private.enqueue('weekly_digest', '{}'::jsonb); end if;
  end if;

  select exists (select 1 from public.job_queue where status = 'queued' and run_after <= now()) into waiting;
  if waiting and site is not null then
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'cron_secret';
    if secret is not null then
      perform net.http_post(
        url := site || '/api/cron/worker',
        headers := jsonb_build_object('Authorization', 'Bearer ' || secret, 'Content-Type', 'application/json'),
        body := '{}'::jsonb,
        timeout_milliseconds := 5000);
    end if;
  end if;
end $$;

revoke execute on function private.cron_tick() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'platform-tick') then
    perform cron.unschedule('platform-tick');
  end if;
  perform cron.schedule('platform-tick', '* * * * *', 'select private.cron_tick()');
end $$;
