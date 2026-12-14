-- Checks for app push devices (migration 0018). Runs in a transaction and rolls back; every fixture
-- is created here. Run with: psql "$DATABASE_URL" -f supabase/tests/push_devices.sql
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
  if not coalesce(p_ok, false) then raise exception 'push check failed: %', p_name; end if;
  raise notice 'ok: %', p_name;
end $$;

create or replace function pg_temp.user(p_email text) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) values (v, p_email);
  insert into public.profiles (id, email) values (v, p_email) on conflict (id) do nothing;
  return v;
end $$;

do $$
declare
  a uuid := pg_temp.user('push-a@test.invalid');
  b uuid := pg_temp.user('push-b@test.invalid');
  tok text := 'tok_' || repeat('a', 40);
  jobs_before int;
  failed boolean;
begin
  -- Signed out: cannot register.
  perform pg_temp.as_anon();
  failed := false;
  begin perform public.register_push_device(tok, 'ios', 'ar'); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'anon cannot register');
  perform pg_temp.check(not exists (select 1 from public.push_devices), 'anon sees no devices');

  -- A registers; bad input is refused.
  perform pg_temp.as_uid(a);
  perform public.register_push_device(tok, 'ios', 'en');
  perform pg_temp.check((select count(*) from public.push_devices where user_id = a and locale = 'en') = 1, 'A registers a device');
  failed := false;
  begin perform public.register_push_device('short', 'ios'); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'short token refused');
  failed := false;
  begin perform public.register_push_device(tok || 'x', 'web'); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'unknown platform refused');
  failed := false;
  begin insert into public.push_devices (token, user_id, platform) values (tok || 'z', a, 'ios'); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'no direct insert');

  -- B cannot see A's device; registering the same phone under B moves it.
  perform pg_temp.as_uid(b);
  perform pg_temp.check(not exists (select 1 from public.push_devices), 'B cannot see A''s device');
  perform public.register_push_device(tok, 'ios', 'ar');
  perform pg_temp.as_admin();
  perform pg_temp.check((select user_id from public.push_devices where token = tok) = b, 'device moves to the new account');
  perform pg_temp.check((select count(*) from public.push_devices) = 1, 'still one row');

  -- A new notification for B queues one push job; one for A (no device now) queues none.
  select count(*) into jobs_before from public.job_queue where kind = 'push_notification';
  insert into public.notifications (user_id, kind, title_ar, body_ar) values (b, 'test', 'عنوان', 'نص');
  perform pg_temp.check((select count(*) from public.job_queue where kind = 'push_notification') = jobs_before + 1, 'notification queues a push');
  insert into public.notifications (user_id, kind, title_ar, body_ar) values (a, 'test', 'عنوان', 'نص');
  perform pg_temp.check((select count(*) from public.job_queue where kind = 'push_notification') = jobs_before + 1, 'no push without a device');

  -- Cap of ten devices per account: the oldest goes.
  perform pg_temp.as_uid(a);
  for i in 1..11 loop perform public.register_push_device('tok_cap_' || lpad(i::text, 20, '0'), 'android'); end loop;
  perform pg_temp.as_admin();
  perform pg_temp.check((select count(*) from public.push_devices where user_id = a) = 10, 'ten devices at most');

  -- After sign-out the phone removes its token without a session.
  perform pg_temp.as_anon();
  perform public.unregister_push_device(tok);
  perform pg_temp.as_admin();
  perform pg_temp.check(not exists (select 1 from public.push_devices where token = tok), 'unregister removes the device');

  -- Deleting the account removes its devices.
  delete from auth.users where id = a;
  delete from public.profiles where id = a;
  perform pg_temp.check(not exists (select 1 from public.push_devices where user_id = a), 'devices removed with the account');
end $$;

rollback;
