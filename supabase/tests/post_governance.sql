-- Checks for posting rules per account type (migration 0020): allowed kinds, allowed communities,
-- first-post review for unverified startups and talent, and the team's review queue. Runs in a
-- transaction and rolls back. Run with: psql "$DATABASE_URL" -f supabase/tests/post_governance.sql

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
  if not coalesce(p_ok, false) then raise exception 'social check failed: %', p_name; end if;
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

create or replace function pg_temp.company(p_owner uuid, p_name text, p_public boolean default true) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.companies (owner_id, company_name, country, legal_status, team_size, one_liner, sectors, business_model,
    stage, customer_description, target_markets, revenue_status, funding_raised, needs, languages, founder_name, founder_role,
    contact_email, phone, consent_privacy_at, is_public)
  values (p_owner, p_name, 'EG', 'not_registered', '1', 'test one liner for the social checks', array[(select slug from public.sectors order by slug limit 1)],
    array['saas'], 'idea', 'test customers for the social checks', array['EG'], '10k_100k', '50k_250k', array['funding'], array['ar'],
    'Test', 'CEO', 'social-company-secret@example.invalid', '+20 100 000 0000', now(), p_public)
  returning id into v;
  return v;
end $$;

do $$
declare
  op uuid; founder uuid; founder_v uuid; tal uuid; tal2 uuid; inv uuid; accel uuid; plain uuid; fan uuid;
  cid uuid; cid_v uuid; org uuid; p1 uuid; p2 uuid; p3 uuid; n int; failed boolean; s1 text; s2 text; r record;
begin
  select slug into s1 from public.sectors order by slug limit 1;
  select slug into s2 from public.sectors order by slug offset 1 limit 1;
  perform pg_temp.as_admin();
  op := pg_temp.user('gov-op@example.invalid', 'operator');
  founder := pg_temp.user('gov-founder@example.invalid');
  founder_v := pg_temp.user('gov-founder-verified@example.invalid');
  tal := pg_temp.user('gov-talent@example.invalid');
  tal2 := pg_temp.user('gov-talent-nosectors@example.invalid');
  inv := pg_temp.user('gov-investor@example.invalid');
  accel := pg_temp.user('gov-accel@example.invalid');
  plain := pg_temp.user('gov-plain@example.invalid');
  fan := pg_temp.user('gov-fan@example.invalid');
  cid := pg_temp.company(founder, 'Gov Startup');            -- sectors: {s1}, not verified
  cid_v := pg_temp.company(founder_v, 'Gov Verified Startup');
  insert into public.company_verifications (company_id) values (cid_v);
  insert into public.organizations (slug, name) values ('gov-test-org', 'Gov Accelerator') returning id into org;
  insert into public.organization_members (organization_id, user_id, role) values (org, accel, 'admin');
  insert into public.investor_profiles (user_id, display_name, kind, country, contact_email, status, sectors)
  values (inv, 'Gov Investor', 'angel', 'EG', 'gov-inv@example.invalid', 'approved', array[s2]);
  insert into public.talent_profiles (user_id, display_name, primary_role, country, contact_email, headline, sectors)
  values (tal, 'Gov Talent', 'engineering', 'EG', 'gov-tal@example.invalid', 'Designer', array[s1]);
  insert into public.talent_profiles (user_id, display_name, primary_role, country, contact_email, headline)
  values (tal2, 'Gov Talent Two', 'engineering', 'EG', 'gov-tal2@example.invalid', 'Engineer');
  insert into public.follows (follower_id, target_kind, target_id) values (fan, 'company', cid::text);

  -- ------------------------------------------------ startup (not verified): kinds, sectors, first-post review
  perform pg_temp.as_uid(founder);
  select * into r from public.my_posting_rules() where actor_kind = 'company';
  perform pg_temp.check(r.kinds = private.post_kinds_for('company') and r.sectors = array[s1] and r.review_first, 'startup rules: its kinds, its sectors, first post reviewed');
  insert into public.posts (author_id, actor_kind, company_id, kind, body, sectors) values (founder, 'company', cid, 'launch', 'We launched', array[s1]) returning id into p1;
  perform pg_temp.check((select hidden_at is not null and hidden_reason = 'held_for_review' from public.posts where id = p1), 'unverified startup: first post held');
  perform pg_temp.as_admin();
  perform pg_temp.check(not exists (select 1 from public.notifications where user_id = fan and kind = 'social_post'), 'followers are not told about a held post');
  perform pg_temp.as_uid(founder);
  failed := false;
  begin insert into public.posts (author_id, actor_kind, company_id, kind, body, opportunity_id)
        values (founder, 'company', cid, 'opportunity', 'x', (select id from public.opportunities where status = 'published' limit 1));
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'a startup cannot post an opportunity');
  failed := false;
  begin insert into public.posts (author_id, actor_kind, company_id, kind, body, sectors) values (founder, 'company', cid, 'update', 'x', array[s2]);
  exception when others then failed := sqlerrm like '%community outside%'; end;
  perform pg_temp.check(failed, 'a startup cannot post into a community outside its sectors');
  insert into public.posts (author_id, actor_kind, company_id, kind, body) values (founder, 'company', cid, 'update', 'Second while waiting') returning id into p2;
  perform pg_temp.check((select hidden_at is not null from public.posts where id = p2), 'still held while nothing is shown yet');
  perform pg_temp.as_anon();
  perform pg_temp.check(not exists (select 1 from public.social_feed() where id in (p1, p2)), 'held posts are not in the public feed');
  perform pg_temp.as_uid(founder);
  perform pg_temp.check(exists (select 1 from public.posts where id = p1), 'the author still sees a held post');
  perform pg_temp.check((select count(*) from public.operator_review_queue()) = 0, 'a founder cannot read the review queue');
  perform pg_temp.as_uid(op);
  select count(*) into n from public.operator_review_queue() where post_id in (p1, p2);
  perform pg_temp.check(n = 2, 'the team sees both held posts in the queue');
  perform public.operator_moderate('post', p1, false);
  perform public.operator_moderate('post', p2, true, 'rejected_in_review');
  perform pg_temp.check((select hidden_at is null and hidden_reason is null from public.posts where id = p1), 'showing a held post publishes it');
  select count(*) into n from public.operator_review_queue() where post_id in (p1, p2);
  perform pg_temp.check(n = 0, 'shown and rejected posts leave the queue');
  perform pg_temp.as_uid(founder);
  insert into public.posts (author_id, actor_kind, company_id, kind, body) values (founder, 'company', cid, 'milestone', '1,000 users') returning id into p3;
  perform pg_temp.check((select hidden_at is null from public.posts where id = p3), 'after one shown post, the next goes straight out');
  failed := false;
  begin update public.posts set kind = 'opportunity' where id = p3;
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'an edit cannot switch to a kind the account may not post');
  update public.posts set body = '1,000 users this month' where id = p3;
  perform pg_temp.check((select body from public.posts where id = p3) = '1,000 users this month', 'a normal edit still works');

  -- ------------------------------------------------ guided answers (posts.details)
  insert into public.posts (author_id, actor_kind, company_id, kind, body, details)
  values (founder, 'company', cid, 'fundraising', 'Raising a seed round', '{"round":"seed","looking_for":["lead","angels"]}') returning id into p2;
  perform pg_temp.check((select details ->> 'round' from public.posts where id = p2) = 'seed', 'guided answers are stored with the post');
  failed := false;
  begin insert into public.posts (author_id, actor_kind, company_id, kind, body, details) values (founder, 'company', cid, 'update', 'x', '["not","an","object"]');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'details must be an object');
  failed := false;
  begin insert into public.posts (author_id, actor_kind, company_id, kind, body, details) values (founder, 'company', cid, 'update', 'x', jsonb_build_object('topic', repeat('a', 200)));
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'a guided answer cannot be a long text');
  failed := false;
  begin insert into public.posts (author_id, actor_kind, company_id, kind, body, details) values (founder, 'company', cid, 'update', 'x', '{"topic":{"nested":true}}');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'a guided answer cannot be a nested object');
  perform pg_temp.as_anon();
  perform pg_temp.check((select details ->> 'round' from public.posts where id = p2) = 'seed', 'readers can read the guided answers of a visible post');
  perform pg_temp.as_uid(founder);

  -- ------------------------------------------------ verified startup: no review
  perform pg_temp.as_uid(founder_v);
  insert into public.posts (author_id, actor_kind, company_id, kind, body) values (founder_v, 'company', cid_v, 'fundraising', 'Raising our seed') returning id into p1;
  perform pg_temp.check((select hidden_at is null from public.posts where id = p1), 'verified startup: first post goes straight out');

  -- ------------------------------------------------ accelerator
  perform pg_temp.as_uid(accel);
  insert into public.posts (author_id, actor_kind, organization_id, kind, body, sectors) values (accel, 'organization', org, 'win', 'Our cohort won', array[s1, s2]) returning id into p1;
  perform pg_temp.check((select hidden_at is null from public.posts where id = p1), 'accelerator: posts go out, into any community');
  foreach s1 in array array['launch','milestone','hiring','fundraising','ask'] loop
    failed := false;
    begin insert into public.posts (author_id, actor_kind, organization_id, kind, body) values (accel, 'organization', org, s1, 'x');
    exception when others then failed := true; end;
    perform pg_temp.check(failed, 'accelerator cannot post ' || s1);
  end loop;
  select slug into s1 from public.sectors order by slug limit 1;

  -- ------------------------------------------------ investor
  perform pg_temp.as_uid(inv);
  insert into public.posts (author_id, actor_kind, kind, body, sectors) values (inv, 'investor', 'insight', 'What I look for', array[s2]) returning id into p1;
  perform pg_temp.check((select hidden_at is null from public.posts where id = p1), 'approved investor: posts go out in their sectors');
  foreach s1 in array array['update','launch','hiring','fundraising','opportunity'] loop
    failed := false;
    begin insert into public.posts (author_id, actor_kind, kind, body) values (inv, 'investor', s1, 'x');
    exception when others then failed := true; end;
    perform pg_temp.check(failed, 'investor cannot post ' || s1);
  end loop;
  select slug into s1 from public.sectors order by slug limit 1;
  failed := false;
  begin insert into public.posts (author_id, actor_kind, kind, body, sectors) values (inv, 'investor', 'insight', 'x', array[s1]);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'investor cannot post outside their sectors of interest');

  -- ------------------------------------------------ talent
  perform pg_temp.as_uid(tal);
  insert into public.posts (author_id, actor_kind, kind, body, sectors) values (tal, 'talent', 'update', 'Open to work for equity', array[s1]) returning id into p1;
  perform pg_temp.check((select hidden_reason = 'held_for_review' from public.posts where id = p1), 'talent: first post held');
  failed := false;
  begin insert into public.posts (author_id, actor_kind, kind, body) values (tal, 'talent', 'event', 'x');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'talent cannot post an event');
  perform pg_temp.as_uid(tal2);
  failed := false;
  begin insert into public.posts (author_id, actor_kind, kind, body, sectors) values (tal2, 'talent', 'insight', 'x', array[s1]);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'talent with no sectors cannot tag a community');
  insert into public.posts (author_id, actor_kind, kind, body) values (tal2, 'talent', 'insight', 'No community tag') returning id into p1;
  perform pg_temp.check(p1 is not null, 'talent with no sectors can still post without a community');

  -- ------------------------------------------------ plain member and team
  perform pg_temp.as_uid(plain);
  perform pg_temp.check((select count(*) from public.my_posting_rules()) = 0, 'a plain account has no posting rules');
  perform pg_temp.as_uid(op);
  insert into public.posts (author_id, actor_kind, kind, body, sectors) values (op, 'team', 'fundraising', 'Team can post anything', array[s1, s2]) returning id into p1;
  perform pg_temp.check((select hidden_at is null from public.posts where id = p1), 'the team posts any kind, anywhere, without review');
end $$;

rollback;
