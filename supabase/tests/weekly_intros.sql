-- Checks for Weekly Tashbek (migration 0021): opt-in, who gets paired with whom and why, fairness,
-- double opt-in, a "not now" never shown to the other side, matched conversations, the team's
-- totals and hand-made intros, and privacy of private fields. Runs in a transaction and rolls back.
-- Run with: psql "$DATABASE_URL" -f supabase/tests/weekly_intros.sql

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
  if not coalesce(p_ok, false) then raise exception 'intro check failed: %', p_name; end if;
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

create or replace function pg_temp.company(p_owner uuid, p_name text, p_sector text, p_needs text[], p_raising boolean)
returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.companies (owner_id, company_name, country, legal_status, team_size, one_liner, sectors, business_model,
    stage, customer_description, target_markets, revenue_status, funding_raised, needs, languages, founder_name, founder_role,
    contact_email, phone, consent_privacy_at, currently_raising)
  values (p_owner, p_name, 'EG', 'not_registered', '1', 'test one liner for the intro checks', array[p_sector],
    array['saas'], 'pre_revenue', 'test customers for the intro checks', array['EG'], '10k_100k', '50k_250k', p_needs, array['ar'],
    'Test', 'CEO', 'intro-company-secret@example.invalid', '+20 100 000 0000', now(), p_raising)
  returning id into v;
  return v;
end $$;

create or replace function pg_temp.intros_of(p_uid uuid) returns int language sql as $$
  select count(*)::int from public.intros where p_uid in (user_a, user_b);
$$;

create or replace function pg_temp.intro_between(p1 uuid, p2 uuid) returns uuid language sql as $$
  select id from public.intros where pair_key = least(p1::text, p2::text) || ':' || greatest(p1::text, p2::text);
$$;

do $$
declare
  op uuid; fa uuid; fb uuid; fc uuid; inv uuid; tal uuid; tal2 uuid; accel uuid; plain uuid; seed uuid;
  ca uuid; cb uuid; cc uuid; org uuid; i1 uuid; i2 uuid; i3 uuid; conv uuid; n int; failed boolean; r record; j jsonb;
  s1 text := 'fintech'; s2 text := 'edtech';
begin
  perform pg_temp.as_admin();
  op := pg_temp.user('intro-op@example.invalid', 'operator');
  fa := pg_temp.user('intro-founder-a@example.invalid');
  fb := pg_temp.user('intro-founder-b@example.invalid');
  fc := pg_temp.user('intro-founder-c@example.invalid');
  inv := pg_temp.user('intro-investor@example.invalid');
  tal := pg_temp.user('intro-talent@example.invalid');
  tal2 := pg_temp.user('intro-talent-sales@example.invalid');
  accel := pg_temp.user('intro-accel@example.invalid');
  plain := pg_temp.user('intro-plain@example.invalid');
  seed := pg_temp.user('intro-seed@example.invalid');
  update public.profiles set is_seed = true where id = seed;

  ca := pg_temp.company(fa, 'Intro Startup A', s1, array['funding','technical_talent','co_founder'], true);
  cb := pg_temp.company(fb, 'Intro Startup B', s1, array['funding','customers'], false);
  cc := pg_temp.company(fc, 'Intro Startup C', s2, array['customers'], false);
  insert into public.equity_roles (company_id, title, description, category, compensation_type)
  values (ca, 'Founding engineer', 'Build the first version of the product with us.', 'engineering', 'equity');
  insert into public.investor_profiles (user_id, display_name, kind, country, contact_email, status, sectors, rounds, geographies,
    ticket_min, ticket_max, thesis)
  values (inv, 'Intro Investor', 'angel', 'EG', 'intro-inv-secret@example.invalid', 'approved', array[s1], array['seed'], array['EG'],
    77777, 99999, 'secret thesis text');
  insert into public.talent_profiles (user_id, display_name, primary_role, country, contact_email, sectors, compensation_types, work_modes)
  values (tal, 'Intro Engineer', 'engineering', 'EG', 'intro-tal-secret@example.invalid', array[s1], array['equity','cofounder'], array['remote']);
  insert into public.talent_profiles (user_id, display_name, primary_role, country, contact_email, sectors, compensation_types)
  values (tal2, 'Intro Seller', 'sales', 'EG', 'intro-tal2-secret@example.invalid', array[s1], array['cofounder']);
  insert into public.organizations (slug, name, country) values ('intro-test-org', 'Intro Accelerator', 'EG') returning id into org;
  insert into public.organization_members (organization_id, user_id, role) values (org, accel, 'admin');
  insert into public.opportunities (slug, title_ar, title_en, type, organizer_name, description_ar, deadline, location_type,
    status, organization_id, application_url, created_by, benefit_types)
  select 'intro-test-program', 'برنامج اختبار', 'Test program', 'accelerator', 'Intro Accelerator', 'وصف البرنامج للاختبار',
         (now() at time zone 'Africa/Cairo')::date + 20, 'online', 'published', org, 'https://example.com/apply', op, array['mentorship'];

  -- ------------------------------------------------ access
  perform pg_temp.as_anon();
  failed := false;
  begin perform public.my_intros(); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'visitors cannot read intros');
  perform pg_temp.as_uid(plain);
  failed := false;
  begin perform 1 from public.intros limit 1; exception when others then failed := true; end;
  perform pg_temp.check(failed, 'nobody reads the intros table directly');
  failed := false;
  begin perform public.save_intro_settings(true, 'company', ca, null, array['investors'], null, 2, true);
  exception when others then failed := sqlerrm like '%bad identity%'; end;
  perform pg_temp.check(failed, 'a member cannot opt in as someone else''s startup');
  failed := false;
  begin perform public.save_intro_settings(true, 'investor', null, null, array['startups'], null, 2, true);
  exception when others then failed := sqlerrm like '%bad identity%'; end;
  perform pg_temp.check(failed, 'a member without an approved investor account cannot opt in as an investor');

  -- ------------------------------------------------ opt-in and the first round right away
  perform pg_temp.as_uid(fa);
  n := public.save_intro_settings(true, 'company', ca, null, array['investors','talent','accelerators','startups'], 'A technical co-founder', 2, true);
  perform pg_temp.check(n = 0, 'alone on Weekly Tashbek: no intro yet');
  perform pg_temp.as_uid(inv);
  n := public.save_intro_settings(true, 'investor', null, null, array['startups'], null, 2, true);
  perform pg_temp.check(n = 1, 'an investor who opts in is introduced right away');
  perform pg_temp.as_admin();
  i1 := pg_temp.intro_between(fa, inv);
  perform pg_temp.check(i1 is not null, 'the raising fintech startup meets the fintech seed investor');
  perform pg_temp.as_admin();
  perform pg_temp.check(not exists (select 1 from public.intros where pair_key like '%' || fb::text || '%'), 'someone who did not opt in is never paired');
  select * into r from public.intros where id = i1;
  j := case when r.user_a = fa then r.reasons_for_a else r.reasons_for_b end;
  perform pg_temp.check(j @> '[{"k":"invests_sector"}]' and j @> '[{"k":"invests_stage"}]', 'the startup is told the investor backs its sector and stage');
  j := case when r.user_a = inv then r.reasons_for_a else r.reasons_for_b end;
  perform pg_temp.check(j @> '[{"k":"raising"}]' and j @> '[{"k":"in_your_sector"}]', 'the investor is told the startup is raising in their sector');
  perform pg_temp.check(position('10k_100k' in (r.reasons_for_a::text || r.reasons_for_b::text)) = 0
    and position('50k_250k' in (r.reasons_for_a::text || r.reasons_for_b::text)) = 0
    and position('7777' in (r.reasons_for_a::text || r.reasons_for_b::text)) = 0
    and position('secret' in (r.reasons_for_a::text || r.reasons_for_b::text)) = 0, 'reasons never carry revenue, funding, tickets, thesis or contacts');
  perform pg_temp.check(exists (select 1 from public.notifications where user_id = fa and kind = 'intro_new')
    and exists (select 1 from public.notifications where user_id = inv and kind = 'intro_new'), 'both sides are notified');

  -- ------------------------------------------------ everyone else opts in, the weekly round
  perform pg_temp.as_uid(tal);
  perform public.save_intro_settings(true, 'talent', null, null, array['startups','talent'], null, 2, true);
  perform pg_temp.as_uid(tal2);
  perform public.save_intro_settings(true, 'talent', null, null, array['startups','talent'], 'A technical co-founder for fintech', 1, true);
  perform pg_temp.as_uid(accel);
  perform public.save_intro_settings(true, 'organization', null, org, array['startups','investors'], null, 3, true);
  perform pg_temp.as_uid(fb);
  perform public.save_intro_settings(true, 'company', cb, null, array['startups','accelerators'], null, 2, false);
  perform pg_temp.as_uid(fc);
  perform public.save_intro_settings(true, 'company', cc, null, array['startups'], null, 2, true);
  perform pg_temp.as_uid(op);
  perform public.operator_run_intro_round();
  perform pg_temp.as_admin();
  perform pg_temp.check(pg_temp.intro_between(fa, tal) is not null or pg_temp.intro_between(tal, tal2) is not null, 'the engineer meets the startup with an open engineering role or a co-founder');
  perform pg_temp.check((select bool_and(pg_temp.intros_of(u) <= s.per_week) from public.intro_settings s, lateral (select s.user_id u) x), 'nobody gets more intros than they asked for');
  perform pg_temp.check((select count(*) from public.intros) = (select count(distinct pair_key) from public.intros), 'a pair is never introduced twice');
  perform pg_temp.check(pg_temp.intros_of(fc) = 0, 'an edtech startup with no match in its sector gets no forced intro');
  perform pg_temp.check(pg_temp.intros_of(fb) >= 1, 'a peer fintech startup gets an intro');
  perform pg_temp.check(pg_temp.intro_between(fb, inv) is null, 'a startup that is not after investors is not sent to one');
  perform pg_temp.check(pg_temp.intros_of(seed) = 0, 'demo (seed) accounts are never paired');
  select count(*) into n from public.notifications where user_id = fa and kind = 'intro_new';
  perform pg_temp.as_uid(op);
  perform pg_temp.check(public.operator_run_intro_round() = 0, 'running the round again makes nothing new');
  perform pg_temp.as_admin();
  perform pg_temp.check((select count(*) from public.notifications where user_id = fa and kind = 'intro_new') = n, 'and sends nothing again');

  -- ------------------------------------------------ a "not now" is never shown
  perform pg_temp.as_uid(fa);
  perform pg_temp.check((select state from public.my_intros() where id = i1) = 'new', 'a fresh intro shows as new');
  perform pg_temp.check(public.intro_pending_count() >= 1, 'it counts as waiting for my answer');
  perform pg_temp.check(public.answer_intro(i1, true) = 'waiting', 'saying yes first: waiting for the other side');
  perform pg_temp.as_uid(inv);
  perform pg_temp.check(public.answer_intro(i1, false) = 'passed', 'the investor says not now');
  perform pg_temp.check((select state from public.my_intros() where id = i1) = 'passed', 'the investor sees their own answer');
  perform pg_temp.as_uid(fa);
  perform pg_temp.check((select state from public.my_intros() where id = i1) = 'waiting', 'the startup still sees waiting, not the decline');
  perform pg_temp.check((select to_jsonb(x)::text from public.my_intros() x where x.id = i1) not like '%"no"%', 'the other side''s answer is not in what the startup reads');
  perform pg_temp.check(not exists (select 1 from public.notifications where user_id = fa and kind = 'intro_match'), 'no match notice');
  perform pg_temp.as_admin();
  update public.intros set expires_at = now() - interval '1 minute' where id = i1;
  perform pg_temp.as_uid(fa);
  perform pg_temp.check((select state from public.my_intros() where id = i1) = 'closed', 'after the week: closed, like nobody answered');
  failed := false;
  begin perform public.answer_intro(i1, true); exception when others then failed := sqlerrm like '%closed%'; end;
  perform pg_temp.check(failed, 'a closed intro cannot be answered');

  -- ------------------------------------------------ a match opens a conversation
  perform pg_temp.as_admin();
  i2 := coalesce(pg_temp.intro_between(fa, tal), pg_temp.intro_between(tal, tal2));
  select * into r from public.intros where id = i2;
  perform pg_temp.as_uid(plain);
  failed := false;
  begin perform public.answer_intro(i2, true); exception when others then failed := sqlerrm like '%not found%'; end;
  perform pg_temp.check(failed, 'someone outside the intro cannot answer it');
  perform pg_temp.as_uid(r.user_a);
  failed := false;
  begin perform public.message_intro(i2, 'hello'); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'no conversation before both say yes');
  perform public.answer_intro(i2, true);
  perform pg_temp.as_uid(r.user_b);
  perform pg_temp.check(public.answer_intro(i2, true) = 'matched', 'both yes: matched');
  perform pg_temp.as_admin();
  perform pg_temp.check((select count(*) from public.notifications where kind = 'intro_match' and user_id in (r.user_a, r.user_b)) = 2, 'both hear about the match');
  perform pg_temp.as_uid(r.user_b);
  conv := public.message_intro(i2, 'Hi! Glad Tashbek introduced us.');
  perform pg_temp.check(conv is not null and (select conversation_id from public.my_intros() where id = i2) = conv, 'the first message opens the conversation');
  perform pg_temp.as_uid(r.user_a);
  perform pg_temp.check((select not is_request from public.my_conversations() where id = conv), 'for the other side it is a conversation, not a request');
  perform public.send_message(conv, 'Hi back');
  perform pg_temp.check(public.message_intro(i2, 'Tuesday 6pm?') = conv, 'writing again from the intro continues the same conversation');
  perform public.intro_feedback(i2, 'met');
  perform pg_temp.check((select my_feedback from public.my_intros() where id = i2) = 'met', 'feedback after a match');
  failed := false;
  begin perform public.intro_feedback(i1, 'met'); exception when others then failed := true; end;
  perform pg_temp.check(failed or not (fa in (r.user_a, r.user_b)), 'no feedback on an intro that did not match');

  -- ------------------------------------------------ the team
  perform pg_temp.as_uid(fa);
  failed := false;
  begin perform public.operator_intro_overview(); exception when others then failed := sqlerrm like '%forbidden%'; end;
  perform pg_temp.check(failed, 'a founder cannot read the team''s totals');
  perform pg_temp.as_uid(op);
  j := public.operator_intro_overview();
  perform pg_temp.check((j ->> 'opted_in')::int = 7 and (j ->> 'eligible')::int = 7, 'the team sees how many opted in');
  perform pg_temp.check(position(fa::text in j::text) = 0 and position(inv::text in j::text) = 0, 'totals name nobody');
  perform pg_temp.check((select count(*) from public.operator_intro_people()) = 7, 'the team can pick from everyone eligible');
  i3 := public.operator_make_intro(fc, accel, 'Both of you care about edtech in Cairo.');
  perform pg_temp.as_uid(fc);
  perform pg_temp.check((select source = 'team' and team_note like 'Both%' from public.my_intros() where id = i3), 'a hand-made intro carries the team''s note');
  perform pg_temp.as_uid(op);
  failed := false;
  begin perform public.operator_make_intro(fc, accel, null); exception when others then failed := sqlerrm like '%cannot introduce%'; end;
  perform pg_temp.check(failed, 'the team cannot introduce the same two people twice');
  failed := false;
  begin perform public.operator_make_intro(fc, plain, null); exception when others then failed := sqlerrm like '%not eligible%'; end;
  perform pg_temp.check(failed, 'the team cannot introduce someone who did not opt in');

  -- ------------------------------------------------ declined message requests and opting out
  perform pg_temp.as_admin();
  delete from public.intros;
  insert into public.conversations (pair_key, created_by) values (least(fa::text, inv::text) || ':' || greatest(fa::text, inv::text), fa) returning id into conv;
  insert into public.conversation_members (conversation_id, user_id, accepted, declined_at) values (conv, fa, true, null), (conv, inv, false, now());
  perform private.run_intro_round(private.intro_week() + 7, null);
  perform pg_temp.check(pg_temp.intro_between(fa, inv) is null, 'someone who declined a message request is never paired with its sender');
  perform pg_temp.as_uid(tal);
  perform public.save_intro_settings(false, 'talent', null, null, array['startups'], null, 2, true);
  perform pg_temp.as_admin();
  perform pg_temp.check(not exists (select 1 from private.intro_people() where user_id = tal), 'turning it off takes you out of the next round');
  update public.talent_profiles set hidden_at = now() where user_id = tal2;
  perform pg_temp.check(not exists (select 1 from private.intro_people() where user_id = tal2), 'a profile the team hid is never introduced');

  -- ------------------------------------------------ the email digest and the data export
  perform pg_temp.as_uid(fa);
  failed := false;
  begin perform public.worker_intro_digest(private.intro_week()); exception when others then failed := true; end;
  perform pg_temp.check(failed, 'a member cannot read the email digest');
  perform pg_temp.as_admin();
  select count(*) into n from public.worker_intro_digest(private.intro_week() + 7) d where d.user_id = fb;
  perform pg_temp.check(n = 0, 'someone who turned intro emails off gets none');
  perform pg_temp.as_uid(fa);
  j := public.export_my_data();
  perform pg_temp.check(j ? 'weekly_tashbek_settings' and j ? 'weekly_tashbek_intros', 'the data export includes Weekly Tashbek');

  raise notice 'WEEKLY_INTROS_ALL_OK';
end $$;

rollback;
