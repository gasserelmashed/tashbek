-- Checks for the social layer (migration 0019): posts, identities, reactions, comments, polls,
-- follows, messages, reports and verification. Runs in a transaction and rolls back; every fixture is
-- created here. Run with: psql "$DATABASE_URL" -f supabase/tests/social_network.sql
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
  op uuid; founder uuid; founder2 uuid; tal uuid; inv uuid; inv_pending uuid; accel uuid; plain uuid; stranger uuid;
  cid uuid; cid2 uuid; org uuid; rid uuid; oid uuid;
  p_company uuid; p_private uuid; p_members uuid; p_org uuid; p_inv uuid; p_tal uuid; p_team uuid; p_poll uuid;
  cm uuid; conv uuid; n int; failed boolean; st text; sector text; j jsonb; b boolean;
begin
  select slug into sector from public.sectors order by slug limit 1;
  perform pg_temp.as_admin();
  op := pg_temp.user('social-op@example.invalid', 'operator');
  founder := pg_temp.user('social-founder@example.invalid');
  founder2 := pg_temp.user('social-founder2@example.invalid');
  tal := pg_temp.user('social-talent@example.invalid');
  inv := pg_temp.user('social-investor@example.invalid');
  inv_pending := pg_temp.user('social-investor-pending@example.invalid');
  accel := pg_temp.user('social-accel@example.invalid');
  plain := pg_temp.user('social-plain@example.invalid');
  stranger := pg_temp.user('social-stranger@example.invalid');
  cid := pg_temp.company(founder, 'Social Test Co');
  cid2 := pg_temp.company(founder2, 'Social Hidden Co', false);
  insert into public.organizations (slug, name) values ('social-test-org', 'Social Test Accelerator') returning id into org;
  insert into public.organization_members (organization_id, user_id, role) values (org, accel, 'admin');
  insert into public.investor_profiles (user_id, display_name, kind, country, contact_email, status, firm_name, title)
  values (inv, 'Test Investor', 'angel', 'EG', 'investor-secret@example.invalid', 'approved', 'Test Capital', 'Partner');
  insert into public.investor_profiles (user_id, display_name, kind, country, contact_email)
  values (inv_pending, 'Pending Investor', 'angel', 'EG', 'pending-secret@example.invalid');
  insert into public.talent_profiles (user_id, display_name, primary_role, country, contact_email, headline, sectors)
  values (tal, 'Test Talent', 'engineering', 'EG', 'talent-secret@example.invalid', 'Full-stack engineer', array[sector]);
  -- Both startups are verified so their posts go straight out (first-post review is checked in post_governance.sql).
  insert into public.company_verifications (company_id) values (cid), (cid2);
  insert into public.equity_roles (company_id, title, description, category, compensation_type)
  values (cid, 'CTO co-founder', 'Build the product with us from day one.', 'engineering', 'cofounder') returning id into rid;
  select id into oid from public.opportunities where status = 'published' limit 1;

  -- ---------------------------------------------------------------- posting as an identity
  perform pg_temp.as_uid(founder);
  insert into public.posts (author_id, actor_kind, company_id, kind, body, role_id, reaction_count, hidden_at)
  values (founder, 'company', cid, 'hiring', '  We are looking for a CTO co-founder  ', rid, 99, now()) returning id into p_company;
  perform pg_temp.check((select reaction_count from public.posts where id = p_company) = 0, 'counters start at zero');
  perform pg_temp.check((select hidden_at from public.posts where id = p_company) is null, 'author cannot pre-hide a post');
  perform pg_temp.check((select body from public.posts where id = p_company) = 'We are looking for a CTO co-founder', 'body trimmed');
  insert into public.posts (author_id, actor_kind, company_id, kind, body, visibility)
  values (founder, 'company', cid, 'update', 'Members-only update', 'members') returning id into p_members;
  insert into public.posts (author_id, actor_kind, company_id, kind, body, poll_options)
  values (founder, 'company', cid, 'ask', 'Which pricing would you pay?', array['Monthly', 'Yearly', 'Lifetime']) returning id into p_poll;
  failed := false;
  begin insert into public.posts (author_id, actor_kind, company_id, body) values (founder, 'company', cid2, 'Pretending to be another startup');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot post as another company');
  failed := false;
  begin insert into public.posts (author_id, actor_kind, kind, body) values (founder, 'team', 'update', 'Pretending to be the team');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'a founder cannot post as the Tashbek team');
  failed := false;
  begin insert into public.posts (author_id, actor_kind, company_id, kind, body, sectors) values (founder, 'company', cid, 'update', 'x', array['no-such-sector']);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'unknown sector rejected');
  failed := false;
  begin insert into public.posts (author_id, actor_kind, company_id, kind, body, image_path) values (founder, 'company', cid, 'update', 'x', tal::text || '/a.png');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot attach a picture from another person''s folder');
  insert into public.posts (author_id, actor_kind, company_id, kind, body) values (founder2, 'company', cid, 'update', 'Written as someone else') returning id into cm;
  perform pg_temp.check((select author_id from public.posts where id = cm) = founder, 'author_id is forced to the signed-in person');
  delete from public.posts where id = cm;
  perform pg_temp.check(not exists (select 1 from public.posts where id = cm), 'the author can delete their post');

  perform pg_temp.as_uid(founder2);
  insert into public.posts (author_id, actor_kind, company_id, kind, body) values (founder2, 'company', cid2, 'launch', 'We launched (private company)') returning id into p_private;

  perform pg_temp.as_uid(plain);
  failed := false;
  begin insert into public.posts (author_id, actor_kind, kind, body) values (plain, 'talent', 'update', 'I have no identity');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'an account without an identity cannot post');
  select count(*) into n from public.my_social_identities();
  perform pg_temp.check(n = 0, 'a plain account has no identities');

  perform pg_temp.as_uid(inv_pending);
  failed := false;
  begin insert into public.posts (author_id, actor_kind, kind, body) values (inv_pending, 'investor', 'insight', 'Not approved yet');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'an investor waiting for approval cannot post as investor');

  perform pg_temp.as_uid(inv);
  insert into public.posts (author_id, actor_kind, kind, body) values (inv, 'investor', 'insight', 'What I look for at pre-seed') returning id into p_inv;
  failed := false;
  begin insert into public.posts (author_id, actor_kind, kind, body) values (inv, 'investor', 'fundraising', 'We are raising');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'only a startup can post a fundraising update');

  perform pg_temp.as_uid(tal);
  insert into public.posts (author_id, actor_kind, kind, body, sectors) values (tal, 'talent', 'update', 'Open to join a fintech for equity', array[sector]) returning id into p_tal;
  -- A talent's first post waits for the team (0020); the team shows it.
  perform pg_temp.as_uid(op);
  perform public.operator_moderate('post', p_tal, false);

  perform pg_temp.as_uid(accel);
  select count(*) into n from public.my_social_identities() where actor_kind = 'organization';
  perform pg_temp.check(n = 1, 'an accelerator member can speak for the accelerator');
  insert into public.posts (author_id, actor_kind, organization_id, kind, body, opportunity_id)
  values (accel, 'organization', org, case when oid is null then 'update' else 'opportunity' end, 'Applications are open', oid) returning id into p_org;
  failed := false;
  begin insert into public.posts (author_id, actor_kind, kind, body, event_place) values (accel, 'organization', 'event', 'Demo day', 'Cairo');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'an event needs a time (and the organization id)');

  perform pg_temp.as_uid(op);
  insert into public.posts (author_id, actor_kind, kind, body, event_at, event_place) values (op, 'team', 'event', 'Tashbek meetup', now() + interval '7 days', 'Cairo') returning id into p_team;

  -- ---------------------------------------------------------------- reading
  perform pg_temp.as_anon();
  select count(*) into n from public.social_feed() where id in (p_company, p_members, p_private, p_inv, p_tal, p_org, p_team, p_poll);
  perform pg_temp.check(n = 6, 'visitors see public posts of listed identities, not members-only or private-company posts');
  select count(*) into n from public.posts where id in (p_members, p_private);
  perform pg_temp.check(n = 0, 'RLS agrees for visitors');
  select actor into j from public.social_feed(p_post => p_company);
  perform pg_temp.check(j ->> 'name' = 'Social Test Co' and j::text not like '%secret%' and j::text not like '%+20%', 'actor card has no contact details');
  select actor into j from public.social_feed(p_post => p_inv);
  perform pg_temp.check(j ->> 'headline' = 'Partner · Test Capital' and (j ->> 'verified')::boolean and j::text not like '%secret%', 'investor card: title and firm, verified, no email');
  select role_title into st from public.social_feed(p_post => p_company);
  perform pg_temp.check(st = 'CTO co-founder', 'a hiring post shows its open role');
  failed := false;
  begin perform public.react_to_post(p_company, 'clap');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'visitors cannot react');
  failed := false;
  begin insert into public.posts (author_id, actor_kind, kind, body) values (op, 'team', 'update', 'anon');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'visitors cannot post');

  perform pg_temp.as_uid(plain);
  select count(*) into n from public.social_feed() where id in (p_members, p_private);
  perform pg_temp.check(n = 1, 'members see members-only posts, never a private company''s');
  perform pg_temp.as_uid(founder2);
  select count(*) into n from public.social_feed() where id = p_private;
  perform pg_temp.check(n = 1, 'the author still sees their own post');

  -- ---------------------------------------------------------------- reactions, comments, polls
  perform pg_temp.as_uid(plain);
  st := public.react_to_post(p_company, 'clap');
  st := public.react_to_post(p_company, 'collab');
  perform pg_temp.check(st = 'collab', 'changing a reaction keeps one per person');
  perform pg_temp.as_uid(tal);
  perform public.react_to_post(p_company, 'insight');
  perform pg_temp.as_admin();
  perform pg_temp.check((select reaction_count from public.posts where id = p_company) = 2, 'reaction count kept by the database');
  perform pg_temp.check((select count(*) from public.notifications where user_id = founder and kind = 'social_collab') = 1, 'a collab reaction tells the founder');
  perform pg_temp.as_uid(plain);
  perform pg_temp.check(public.react_to_post(p_company, 'collab') is null, 'the same reaction again removes it');
  failed := false;
  begin insert into public.post_reactions (post_id, user_id, kind) values (p_company, plain, 'clap');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'reactions only through the function');
  perform pg_temp.as_uid(founder);
  update public.posts set reaction_count = 1000, body = 'We are looking for a CTO co-founder (edited)' where id = p_company;
  perform pg_temp.check((select reaction_count from public.posts where id = p_company) = 1, 'the author cannot change counters');
  perform pg_temp.check((select edited_at from public.posts where id = p_company) is not null, 'an edit is marked');

  perform pg_temp.as_uid(inv);
  cm := public.add_post_comment(p_company, 'Happy to intro you to a CTO I know', 'investor', null, null);
  failed := false;
  begin perform public.add_post_comment(p_company, 'x', 'company', cid, null);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot comment as a company you don''t own');
  perform pg_temp.as_uid(plain);
  perform public.add_post_comment(p_company, 'Me too', null, null, null);
  perform pg_temp.as_admin();
  perform pg_temp.check((select comment_count from public.posts where id = p_company) = 2, 'comment count kept by the database');
  perform pg_temp.check((select count(*) from public.notifications where user_id = founder and kind = 'social_comment') = 1, 'one comment notice while unread');
  perform pg_temp.as_anon();
  select count(*) into n from public.post_comments_of(p_company);
  perform pg_temp.check(n = 2, 'visitors read comments of public posts');
  select count(*) into n from public.post_comments_of(p_private);
  perform pg_temp.check(n = 0, 'no comments of unreadable posts');
  perform pg_temp.as_uid(tal);
  failed := false;
  begin perform public.delete_post_comment(cm);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot delete someone else''s comment');
  perform pg_temp.as_uid(founder);
  perform public.delete_post_comment(cm);
  perform pg_temp.check((select count(*) from public.post_comments_of(p_company)) = 1, 'the post''s author can remove a comment');

  perform pg_temp.as_uid(plain);
  perform public.vote_in_poll(p_poll, 1);
  perform pg_temp.as_uid(tal);
  perform public.vote_in_poll(p_poll, 1);
  perform public.vote_in_poll(p_poll, 0);
  failed := false;
  begin perform public.vote_in_poll(p_poll, 3);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'no vote for an option that does not exist');
  perform pg_temp.check((select poll_counts from public.social_feed(p_post => p_poll)) = array[1, 1, 0], 'poll counts');
  perform pg_temp.check((select my_vote from public.social_feed(p_post => p_poll)) = 0, 'my vote');

  -- ---------------------------------------------------------------- follows and the following feed
  perform pg_temp.as_uid(stranger);
  perform pg_temp.check(public.toggle_follow('company', cid::text), 'follow a company');
  perform pg_temp.check(public.toggle_follow('person', inv::text), 'follow an investor who posted');
  perform pg_temp.check(public.toggle_follow('sector', sector), 'join a sector community');
  failed := false;
  begin perform public.toggle_follow('company', cid2::text);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot follow a private company');
  failed := false;
  begin perform public.toggle_follow('person', plain::text);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot follow a person with no public page');
  select count(*) into n from public.social_feed(p_scope => 'following') where id in (p_company, p_inv, p_tal, p_org);
  perform pg_temp.check(n = 3, 'following feed: followed company and investor, and the sector community');
  select followers into n from public.social_stats('company', cid::text);
  perform pg_temp.check(n = 1, 'follower count');
  perform pg_temp.as_admin();
  perform pg_temp.check((select count(*) from public.notifications where user_id = founder and kind = 'social_follow') = 1, 'founder hears about a new follower');
  perform pg_temp.as_uid(founder);
  insert into public.posts (author_id, actor_kind, company_id, kind, body) values (founder, 'company', cid, 'launch', 'We are live!');
  perform pg_temp.as_admin();
  perform pg_temp.check((select count(*) from public.notifications where user_id = stranger and kind = 'social_post') = 1, 'followers hear about a launch');
  perform pg_temp.as_uid(stranger);
  select count(*) into n from public.follows;
  perform pg_temp.check(n = 3, 'I see only my own follows');
  perform pg_temp.check(not public.toggle_follow('person', inv::text), 'unfollow');

  -- ---------------------------------------------------------------- member pages
  perform pg_temp.as_anon();
  select card into j from public.member_card(tal);
  perform pg_temp.check(j ->> 'name' = 'Test Talent' and j::text not like '%secret%', 'a talent who posted has a public card without contact details');
  select count(*) into n from public.member_card(plain);
  perform pg_temp.check(n = 0, 'no public card for someone who never posted');

  -- ---------------------------------------------------------------- messages
  perform pg_temp.as_uid(plain);
  conv := public.start_conversation('company', cid::text, 'Hi, can we talk about the CTO role?');
  perform public.send_message(conv, 'Second message');
  perform public.send_message(conv, 'Third message');
  failed := false;
  begin perform public.send_message(conv, 'Fourth before a reply');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'at most 3 messages before the other side replies');
  perform pg_temp.check((select waiting_reply from public.my_conversations() where id = conv), 'sender sees it waits for a reply');
end $$;

select pg_temp.as_admin();

do $$
declare
  founder uuid := (select id from public.profiles where email = 'social-founder@example.invalid');
  plain uuid := (select id from public.profiles where email = 'social-plain@example.invalid');
  tal uuid := (select id from public.profiles where email = 'social-talent@example.invalid');
  op uuid := (select id from public.profiles where email = 'social-op@example.invalid');
  inv uuid := (select id from public.profiles where email = 'social-investor@example.invalid');
  stranger uuid := (select id from public.profiles where email = 'social-stranger@example.invalid');
  cid uuid := (select id from public.companies where owner_id = (select id from public.profiles where email = 'social-founder@example.invalid'));
  conv uuid; p uuid; n int; failed boolean; j jsonb;
begin
  perform pg_temp.check(founder is not null and plain is not null, 'fixtures from the first block are there (first block passed)');
  select c.id into conv from public.conversations c where c.created_by = plain;
  perform pg_temp.check(conv is not null, 'conversation created');

  perform pg_temp.as_uid(founder);
  perform pg_temp.check((select is_request from public.my_conversations() where id = conv), 'founder sees a message request');
  perform pg_temp.check(public.unread_message_count() = 3, 'unread count');
  select other into j from public.my_conversations() where id = conv;
  perform pg_temp.check(j::text not like '%social-plain%', 'the inbox never shows the other person''s email');
  perform public.send_message(conv, 'Sure, let''s talk');
  perform pg_temp.check(not (select is_request from public.my_conversations() where id = conv), 'replying accepts the request');
  perform pg_temp.check(public.unread_message_count() = 0, 'replying marks it read');
  perform pg_temp.as_uid(plain);
  perform public.send_message(conv, 'Fourth message, now allowed');
  perform pg_temp.check(public.start_conversation('company', cid::text, 'Fifth, through the company page') = conv, 'one conversation per pair');
  select count(*) into n from public.messages where conversation_id = conv;
  perform pg_temp.check(n = 6, 'both sides read the messages');

  perform pg_temp.as_uid(tal);
  select count(*) into n from public.messages where conversation_id = conv;
  perform pg_temp.check(n = 0, 'nobody else reads the messages');
  failed := false;
  begin perform public.send_message(conv, 'Butting in');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot write into someone else''s conversation');
  perform pg_temp.as_uid(op);
  select count(*) into n from public.messages where conversation_id = conv;
  perform pg_temp.check(n = 0, 'not even the team reads messages');

  -- A request can be declined; then the starter can't write again.
  perform pg_temp.as_uid(stranger);
  conv := public.start_conversation('person', tal::text, 'Want to join us?');
  perform pg_temp.as_uid(tal);
  perform public.decline_conversation(conv);
  perform pg_temp.check((select count(*) from public.my_conversations() where id = conv) = 0, 'declined requests leave the inbox');
  perform pg_temp.as_uid(stranger);
  failed := false;
  begin perform public.send_message(conv, 'Again?');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'no more messages after a decline');
  failed := false;
  begin perform public.start_conversation('person', plain::text, 'Hello');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'cannot message someone without a public page');
  perform pg_temp.as_anon();
  failed := false;
  begin perform public.start_conversation('company', cid::text, 'anon');
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'visitors cannot message');

  -- ---------------------------------------------------------------- reports and moderation
  select id into p from public.posts where author_id = inv limit 1;
  perform pg_temp.as_uid(plain);  perform public.report_content(p, null, 'spam');
  perform pg_temp.as_uid(plain);  perform public.report_content(p, null, 'spam');
  perform pg_temp.as_uid(tal);    perform public.report_content(p, null, 'fake', 'not a real investor');
  perform pg_temp.check((select count(*) from public.social_feed(p_post => p)) = 1, 'two reports do not hide a post');
  perform pg_temp.as_uid(stranger); perform public.report_content(p, null, 'abuse');
  perform pg_temp.as_anon();
  perform pg_temp.check((select count(*) from public.social_feed(p_post => p)) = 0, 'three reports from different people hide it');
  perform pg_temp.as_uid(inv);
  perform pg_temp.check((select hidden from public.social_feed(p_post => p)), 'the author sees it is hidden');
  update public.posts set hidden_at = null where id = p;
  perform pg_temp.check((select hidden_at from public.posts where id = p) is not null, 'the author cannot unhide it');
  perform pg_temp.as_uid(plain);
  failed := false;
  begin perform public.operator_moderate('post', p, false);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'only the team moderates');
  select count(*) into n from public.post_reports;
  perform pg_temp.check(n = 1, 'reporters see only their own reports');
  perform pg_temp.as_uid(op);
  select count(*) into n from public.operator_social_reports() where post_id = p;
  perform pg_temp.check(n = 1, 'the team sees the report queue');
  perform public.operator_moderate('post', p, false);
  perform pg_temp.as_anon();
  perform pg_temp.check((select count(*) from public.social_feed(p_post => p)) = 1, 'the team can show it again');

  -- ---------------------------------------------------------------- verification
  perform pg_temp.as_uid(founder);
  failed := false;
  begin insert into public.company_verifications (company_id) values (cid);
  exception when others then failed := true; end;
  perform pg_temp.check(failed, 'a founder cannot verify their own company');
  perform pg_temp.as_uid(op);
  perform public.operator_set_company_verified(cid, true, 'checked registration');
  perform pg_temp.as_anon();
  select actor into j from public.social_feed(p_company => cid) limit 1;
  perform pg_temp.check((j ->> 'verified')::boolean, 'verified badge on the company''s posts');

  -- ---------------------------------------------------------------- export and deletion
  perform pg_temp.as_uid(plain);
  j := public.export_my_data();
  perform pg_temp.check(jsonb_array_length(j -> 'messages_sent') >= 4 and jsonb_array_length(j -> 'reactions') >= 0
    and j ? 'follows' and j ? 'comments', 'the data export includes the social layer');
  perform pg_temp.as_admin();
  delete from auth.users where id = plain;
  perform pg_temp.check((select count(*) from public.messages where sender_id = plain) = 0
    and (select count(*) from public.post_comments where author_id = plain) = 0, 'deleting an account removes its messages and comments');
end $$;

rollback;
