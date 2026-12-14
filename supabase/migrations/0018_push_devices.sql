-- Push notifications for the iOS and Android apps.
--
-- * push_devices: one row per app install that allowed notifications, keyed by the token Apple (APNs)
--   or Google (FCM) gave it. A token belongs to whoever signed in on that phone last: registering it
--   again under another account moves it. Signing out, deleting the account, or the push service
--   saying the token is dead removes it.
-- * Every in-app notification (public.notifications) for someone with a device queues a
--   push_notification job; the worker sends it to each of their devices. Nothing changes for people
--   without the app.
-- Additive: no existing row or policy loses access.

create table public.push_devices (
  token text primary key check (char_length(token) between 16 and 4096),
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  locale text not null default 'ar' check (locale in ('ar', 'en')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index on public.push_devices (user_id);

comment on table public.push_devices is
  'App installs that accepted push notifications. Private: the owner and the worker. Written through register_push_device / unregister_push_device.';

alter table public.push_devices enable row level security;

-- Owners see and remove their own devices; the worker reads them to send and removes dead tokens.
create policy push_devices_select on public.push_devices for select
  using (user_id = (select auth.uid()) or (select private.is_worker()));
create policy push_devices_delete on public.push_devices for delete
  using (user_id = (select auth.uid()) or (select private.is_worker()));
-- No insert/update policy: writes go through the functions below.

grant select, delete on public.push_devices to authenticated;

-- Called by the app after the person allows notifications. Moves the token to the signed-in account.
create or replace function public.register_push_device(p_token text, p_platform text, p_locale text default 'ar')
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_platform not in ('ios', 'android') then raise exception 'bad platform'; end if;
  if p_token is null or char_length(p_token) not between 16 and 4096 then raise exception 'bad token'; end if;
  -- A phone holds one token, a person rarely more than a few: cap installs per account.
  if (select count(*) from public.push_devices where user_id = uid and token <> p_token) >= 10 then
    delete from public.push_devices where token = (
      select token from public.push_devices where user_id = uid order by last_seen_at asc limit 1);
  end if;
  insert into public.push_devices (token, user_id, platform, locale)
  values (p_token, uid, p_platform, case when p_locale = 'en' then 'en' else 'ar' end)
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, locale = excluded.locale, last_seen_at = now();
end $$;

-- Called by the app when it finds nobody signed in (after sign-out). Knowing the token is enough:
-- only that phone has it, and removing it only stops pushes to that phone.
create or replace function public.unregister_push_device(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_devices where token = p_token;
end $$;

revoke execute on function public.register_push_device(text, text, text) from public, anon;
grant execute on function public.register_push_device(text, text, text) to authenticated;
revoke execute on function public.unregister_push_device(text) from public;
grant execute on function public.unregister_push_device(text) to anon, authenticated;

-- Queue a push for each new in-app notification whose owner has a device.
create or replace function private.queue_push_for_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.push_devices where user_id = new.user_id) then
    perform private.enqueue('push_notification', jsonb_build_object('notification_id', new.id));
  end if;
  return new;
end $$;
revoke execute on function private.queue_push_for_notification() from public, anon, authenticated;

create trigger notifications_queue_push after insert on public.notifications
  for each row execute function private.queue_push_for_notification();
