-- The social layer: Tashbek as a social network for startups.
--
-- Everyone who already has a place on Tashbek gets a voice. A post, a comment or a message is
-- written by one person (author_id) speaking as one of their identities ("actor"):
--   company       the startup they own
--   organization  an accelerator, incubator or fund they are a member of
--   investor      their verified (approved) investor account
--   talent        their talent profile (people who work for a share)
--   team          the Tashbek team (operators)
-- A signed-in account with none of these can read, react, vote, follow and message, but not post.
--
-- * posts: startup-shaped updates (launch, milestone, hiring, fundraising, win, ask, event, insight,
--   update, opportunity), with an optional link, picture, idea-validation poll (2-4 options), event
--   time and place, an open equity role or a published opportunity attached. Public posts are on
--   the open web (startups want to be seen); "members" posts need a sign-in.
-- * post_reactions: one per person per post: clap, insight, support, or "collab" (I want to work
--   with you), which tells the author who raised their hand.
-- * post_comments, poll_votes.
-- * follows: a person follows a company, an organization, a person (investor or talent who posted)
--   or a sector community.
-- * conversations / conversation_members / messages: one-to-one direct messages. The first message
--   lands as a request; replying accepts it. Until then the starter can send at most 3 messages, and
--   the other side can decline (no more messages).
-- * post_reports: anyone signed in can report a post or comment; three open reports hide it until
--   the team looks. The team can hide and show anything.
-- * company_verifications: the team marks a company as verified (badge).
--
-- Private data stays private: investor data, funding and revenue fields are never read here, a
-- talent's or investor's name appears only on posts they chose to write, and contact details are
-- never exposed (people talk through messages). Additive: no existing row or policy loses access.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.company_verifications (
  company_id uuid primary key references public.companies(id) on delete cascade,
  verified_by uuid references public.profiles(id) on delete set null,
  note text check (note is null or char_length(note) <= 500),
  verified_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  actor_kind text not null check (actor_kind in ('company','organization','investor','talent','team')),
  company_id uuid references public.companies(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  kind text not null default 'update' check (kind in
    ('update','launch','milestone','hiring','fundraising','win','ask','event','insight','opportunity')),
  body text not null check (char_length(btrim(body)) between 1 and 3000),
  link_url text check (link_url is null or (link_url ~* '^https?://[^\s]+\.[^\s]+$' and char_length(link_url) <= 500)),
  image_path text check (image_path is null or image_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'),
  sectors text[] not null default '{}' check (cardinality(sectors) <= 3),
  role_id uuid references public.equity_roles(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  event_at timestamptz,
  event_place text check (event_place is null or char_length(event_place) <= 160),
  poll_options text[] check (poll_options is null or (cardinality(poll_options) between 2 and 4
    and coalesce(length(array_to_string(poll_options, '')), 0) <= 320)),
  visibility text not null default 'public' check (visibility in ('public','members')),
  reaction_count int not null default 0,
  comment_count int not null default 0,
  hidden_at timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz,
  constraint post_actor_shape check (
    (actor_kind = 'company') = (company_id is not null)
    and (actor_kind = 'organization') = (organization_id is not null)),
  constraint post_event_shape check (kind <> 'event' or event_at is not null)
);
create index on public.posts (created_at desc) where hidden_at is null;
create index on public.posts (company_id, created_at desc) where company_id is not null;
create index on public.posts (organization_id, created_at desc) where organization_id is not null;
create index on public.posts (author_id, created_at desc);
create index on public.posts using gin (sectors);

comment on table public.posts is
  'Social posts. Read through public.social_feed(); RLS lets the author, the team and (for listed actors) readers see them.';

create table public.post_reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('clap','insight','support','collab')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index on public.post_reactions (user_id);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  actor_kind text not null check (actor_kind in ('company','organization','investor','talent','team','member')),
  company_id uuid references public.companies(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1500),
  hidden_at timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 1000),
  created_at timestamptz not null default now(),
  constraint comment_actor_shape check (
    (actor_kind = 'company') = (company_id is not null)
    and (actor_kind = 'organization') = (organization_id is not null))
);
create index on public.post_comments (post_id, created_at);
create index on public.post_comments (author_id);

create table public.poll_votes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option smallint not null check (option between 0 and 3),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index on public.poll_votes (user_id);

create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  target_kind text not null check (target_kind in ('company','organization','person','sector')),
  target_id text not null check (char_length(target_id) between 1 and 64),
  created_at timestamptz not null default now(),
  primary key (follower_id, target_kind, target_id)
);
create index on public.follows (target_kind, target_id);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  pair_key text not null unique,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  accepted boolean not null default false,
  declined_at timestamptz,
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);
create index on public.conversation_members (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.messages (conversation_id, created_at);
create index on public.messages (sender_id, created_at desc);

create table public.post_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.post_comments(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (reason in ('spam','abuse','fake','other')),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now(),
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  constraint report_target check ((post_id is null) <> (comment_id is null)),
  constraint report_once unique nulls not distinct (reporter_id, post_id, comment_id)
);
create index on public.post_reports (status, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers (private schema: not callable through the API)
-- ---------------------------------------------------------------------------

-- May the signed-in person speak as this identity right now?
create or replace function private.can_act_as(p_kind text, p_company uuid, p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'company' then exists (select 1 from public.companies c
                                 where c.id = p_company and c.owner_id = auth.uid() and c.status = 'active')
    when 'organization' then exists (select 1 from public.organization_members m
                                      where m.organization_id = p_org and m.user_id = auth.uid())
    when 'investor' then exists (select 1 from public.investor_profiles i
                                  where i.user_id = auth.uid() and i.status = 'approved')
    when 'talent' then exists (select 1 from public.talent_profiles t
                                where t.user_id = auth.uid() and t.hidden_at is null)
    when 'team' then private.is_operator()
    when 'member' then auth.uid() is not null
    else false end
  and p_kind in ('company','organization','investor','talent','team','member')
  and (p_kind = 'company' or p_company is null)
  and (p_kind = 'organization' or p_org is null);
$$;

-- Is this identity still one others may see? (A company that went private or inactive, a talent
-- profile the team hid, or an investor no longer approved stops showing.)
create or replace function private.actor_listed(p_kind text, p_company uuid, p_org uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'company' then exists (select 1 from public.companies c where c.id = p_company and c.is_public and c.status = 'active')
    when 'organization' then exists (select 1 from public.organizations o where o.id = p_org)
    when 'investor' then exists (select 1 from public.investor_profiles i where i.user_id = p_user and i.status = 'approved')
    when 'talent' then exists (select 1 from public.talent_profiles t where t.user_id = p_user and t.hidden_at is null)
    when 'team' then exists (select 1 from public.profiles p where p.id = p_user and p.role = 'operator')
    when 'member' then true
    else false end;
$$;

-- May the signed-in viewer (or a visitor) read this post?
create or replace function private.post_readable(p_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p
     where p.id = p_post
       and (p.author_id = auth.uid() or private.is_operator() or private.is_worker()
            or (p.hidden_at is null
                and (p.visibility = 'public' or auth.uid() is not null)
                and private.actor_listed(p.actor_kind, p.company_id, p.organization_id, p.author_id))));
$$;

-- How an identity shows up next to a post, comment or message. Only public facts: names, the
-- company's one-liner and logo, an investor's title and firm, a talent's headline.
create or replace function private.actor_card(p_kind text, p_company uuid, p_org uuid, p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'company' then (select jsonb_build_object('kind', 'company', 'id', c.id, 'name', c.company_name,
        'headline', c.one_liner, 'avatar', c.logo_url, 'slug', c.slug, 'sectors', to_jsonb(c.sectors),
        'verified', exists (select 1 from public.company_verifications v where v.company_id = c.id))
      from public.companies c where c.id = p_company)
    when 'organization' then (select jsonb_build_object('kind', 'organization', 'id', o.id, 'name', o.name,
        'headline', o.description, 'org_kind', o.kind, 'avatar', null, 'slug', o.slug, 'verified', true)
      from public.organizations o where o.id = p_org)
    when 'investor' then (select jsonb_build_object('kind', 'investor', 'id', i.user_id, 'name', i.display_name,
        'headline', nullif(concat_ws(' · ', i.title, i.firm_name), ''), 'avatar', null, 'investor_kind', i.kind,
        'verified', i.status = 'approved')
      from public.investor_profiles i where i.user_id = p_user)
    when 'talent' then (select jsonb_build_object('kind', 'talent', 'id', t.user_id, 'name', t.display_name,
        'headline', t.headline, 'avatar', null, 'primary_role', t.primary_role, 'verified', false)
      from public.talent_profiles t where t.user_id = p_user)
    when 'team' then jsonb_build_object('kind', 'team', 'id', p_user, 'name', null, 'verified', true)
    else jsonb_build_object('kind', 'member', 'id', p_user, 'name', null, 'verified', false)
  end;
$$;

-- A person's main identity, used where they do not pick one (reactions, messages):
-- their company, else their first organization, else investor, talent, team, plain member.
create or replace function private.default_actor(p_user uuid, out kind text, out company_id uuid, out organization_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select c.id into company_id from public.companies c where c.owner_id = p_user and c.status = 'active';
  if company_id is not null then kind := 'company'; return; end if;
  select m.organization_id into organization_id from public.organization_members m
   where m.user_id = p_user order by m.created_at limit 1;
  if organization_id is not null then kind := 'organization'; return; end if;
  if exists (select 1 from public.investor_profiles i where i.user_id = p_user and i.status = 'approved') then kind := 'investor'; return; end if;
  if exists (select 1 from public.talent_profiles t where t.user_id = p_user and t.hidden_at is null) then kind := 'talent'; return; end if;
  if exists (select 1 from public.profiles p where p.id = p_user and p.role = 'operator') then kind := 'team'; return; end if;
  kind := 'member';
end $$;

create or replace function private.person_card(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.actor_card(d.kind, d.company_id, d.organization_id, p_user) from private.default_actor(p_user) d;
$$;

-- A person's public page exists once they wrote a post others can see as investor or talent.
create or replace function private.person_is_public(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p
                  where p.author_id = p_user and p.actor_kind in ('investor','talent') and p.hidden_at is null
                    and private.actor_listed(p.actor_kind, null, null, p_user));
$$;

-- The follow key of a post's actor ('company:<id>', 'organization:<id>', 'person:<user>').
create or replace function private.actor_follow_key(p_kind text, p_company uuid, p_org uuid, p_user uuid) returns text
language sql immutable set search_path = '' as $$
  select case p_kind
    when 'company' then 'company:' || p_company
    when 'organization' then 'organization:' || p_org
    when 'investor' then 'person:' || p_user
    when 'talent' then 'person:' || p_user
    else null end;
$$;

-- Who should hear about something that happened to an identity: the company owner, an
-- organization's members, or the person.
create or replace function private.actor_recipients(p_kind text, p_company uuid, p_org uuid, p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.owner_id from public.companies c where p_kind = 'company' and c.id = p_company
  union
  select m.user_id from public.organization_members m where p_kind = 'organization' and m.organization_id = p_org
  union
  select p_user where p_kind in ('investor','talent','team','member') and p_user is not null;
$$;

create or replace function private.card_name(p_card jsonb, p_lang text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(p_card ->> 'name',
    case p_card ->> 'kind' when 'team' then case p_lang when 'en' then 'The Tashbek team' else 'فريق تشبيك' end
                           else case p_lang when 'en' then 'A Tashbek member' else 'عضو في تشبيك' end end);
$$;

grant execute on function private.can_act_as(text, uuid, uuid), private.actor_listed(text, uuid, uuid, uuid),
  private.post_readable(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function private.posts_before_write() returns trigger
language plpgsql set search_path = '' as $$
declare v_bad text; v_recent int;
  -- report_content() sets tashbek.moderation for its own auto-hide; nothing else can (no API access to set_config).
  v_trusted boolean := private.is_operator() or private.is_worker() or coalesce(current_setting('tashbek.moderation', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    if not private.is_worker() then new.author_id := auth.uid(); end if;
    new.created_at := now();
    new.reaction_count := 0;
    new.comment_count := 0;
    new.edited_at := null;
    if not v_trusted then new.hidden_at := null; new.hidden_reason := null; end if;
    if not private.is_worker() then
      if new.author_id is null or not private.can_act_as(new.actor_kind, new.company_id, new.organization_id) then
        raise exception 'cannot post as this identity';
      end if;
      select count(*) into v_recent from public.posts where author_id = new.author_id and created_at > now() - interval '1 day';
      if v_recent >= 30 then raise exception 'too many posts'; end if;
    end if;
  else
    -- Who wrote it and as whom never changes; counters belong to the triggers below.
    new.id := old.id;
    new.author_id := old.author_id;
    new.actor_kind := old.actor_kind;
    new.company_id := old.company_id;
    new.organization_id := old.organization_id;
    new.created_at := old.created_at;
    new.poll_options := old.poll_options;
    if not v_trusted then new.hidden_at := old.hidden_at; new.hidden_reason := old.hidden_reason; end if;
    if pg_trigger_depth() <= 1 and (new.body is distinct from old.body or new.link_url is distinct from old.link_url) then
      new.edited_at := now();
    end if;
    if pg_trigger_depth() <= 1 then
      new.reaction_count := old.reaction_count;
      new.comment_count := old.comment_count;
    end if;
  end if;

  if new.kind in ('launch','milestone','hiring','fundraising') and new.actor_kind not in ('company','team') then
    raise exception 'only a startup can post this kind';
  end if;
  if new.kind = 'opportunity' and new.opportunity_id is null then raise exception 'opportunity missing'; end if;
  if new.kind <> 'event' then new.event_at := null; new.event_place := null; end if;
  if new.role_id is not null and not exists (select 1 from public.equity_roles r
       where r.id = new.role_id and r.company_id is not distinct from new.company_id) then
    raise exception 'role not found';
  end if;
  if new.opportunity_id is not null and (tg_op = 'INSERT' or new.opportunity_id is distinct from old.opportunity_id)
     and not exists (select 1 from public.opportunities o where o.id = new.opportunity_id and o.status = 'published') then
    raise exception 'opportunity not found';
  end if;
  if new.image_path is not null and split_part(new.image_path, '/', 1) <> new.author_id::text then
    raise exception 'image not yours';
  end if;
  if new.poll_options is not null then
    if exists (select 1 from unnest(new.poll_options) o where char_length(btrim(o)) not between 1 and 80) then
      raise exception 'bad poll option';
    end if;
  end if;
  select s into v_bad from unnest(new.sectors) s where not exists (select 1 from public.sectors x where x.slug = s) limit 1;
  if v_bad is not null then raise exception 'unknown sector %', v_bad; end if;
  new.body := btrim(new.body);
  new.updated_at := now();
  return new;
end $$;
create trigger posts_before_write before insert or update on public.posts
  for each row execute function private.posts_before_write();

-- Followers hear about the posts that matter most (launches, wins, rounds, roles, events).
create or replace function private.posts_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_key text := private.actor_follow_key(new.actor_kind, new.company_id, new.organization_id, new.author_id);
        v_card jsonb; v_ar text; v_en text;
begin
  if new.kind not in ('launch','milestone','hiring','fundraising','win','event','opportunity') or v_key is null
     or new.visibility <> 'public' or new.hidden_at is not null then
    return new;
  end if;
  v_card := private.actor_card(new.actor_kind, new.company_id, new.organization_id, new.author_id);
  v_ar := private.card_name(v_card, 'ar');
  v_en := private.card_name(v_card, 'en');
  insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
  select f.follower_id, 'social_post',
         v_ar || ' نشر ' || case new.kind when 'launch' then 'إطلاق جديد' when 'milestone' then 'إنجاز جديد'
           when 'hiring' then 'إنهم بيدوروا على حد ينضم' when 'fundraising' then 'إنهم بيجمعوا تمويل'
           when 'win' then 'خبر فوز' when 'event' then 'فعالية' else 'فرصة' end,
         left(new.body, 160),
         v_en || ' posted ' || case new.kind when 'launch' then 'a launch' when 'milestone' then 'a milestone'
           when 'hiring' then 'that they are looking for someone to join' when 'fundraising' then 'that they are raising'
           when 'win' then 'a win' when 'event' then 'an event' else 'an opportunity' end,
         left(new.body, 160),
         '/posts/' || new.id
    from public.follows f
   where f.target_kind = split_part(v_key, ':', 1) and f.target_id = split_part(v_key, ':', 2)
     and f.follower_id <> new.author_id
   limit 500;
  return new;
end $$;
create trigger posts_after_insert after insert on public.posts
  for each row execute function private.posts_after_insert();

create or replace function private.post_counts_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_post uuid := coalesce(new.post_id, old.post_id);
begin
  if tg_table_name = 'post_reactions' then
    update public.posts set reaction_count = (select count(*) from public.post_reactions r where r.post_id = v_post) where id = v_post;
  else
    update public.posts set comment_count = (select count(*) from public.post_comments c where c.post_id = v_post and c.hidden_at is null) where id = v_post;
  end if;
  return null;
end $$;
create trigger post_reactions_count after insert or update or delete on public.post_reactions
  for each row execute function private.post_counts_sync();
create trigger post_comments_count after insert or update or delete on public.post_comments
  for each row execute function private.post_counts_sync();

revoke execute on function private.posts_after_insert(), private.post_counts_sync() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security. Writes other than a post itself go through the functions below.
-- ---------------------------------------------------------------------------
alter table public.company_verifications enable row level security;
alter table public.posts enable row level security;
alter table public.post_reactions enable row level security;
alter table public.post_comments enable row level security;
alter table public.poll_votes enable row level security;
alter table public.follows enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.post_reports enable row level security;

-- Being verified is public; only the team marks it.
create policy company_verifications_select on public.company_verifications for select using (true);
create policy company_verifications_write on public.company_verifications for all
  using ((select private.is_operator()) or (select private.is_worker()))
  with check ((select private.is_operator()) or (select private.is_worker()));

create policy posts_select on public.posts for select
  using (author_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker())
         or (hidden_at is null and (visibility = 'public' or (select auth.uid()) is not null)
             and private.actor_listed(actor_kind, company_id, organization_id, author_id)));
create policy posts_insert on public.posts for insert
  with check ((author_id = (select auth.uid()) and private.can_act_as(actor_kind, company_id, organization_id))
              or (select private.is_worker()));
create policy posts_update on public.posts for update
  using (author_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()))
  with check (author_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy posts_delete on public.posts for delete
  using (author_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));

create policy post_reactions_select on public.post_reactions for select
  using (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy post_reactions_write on public.post_reactions for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

create policy post_comments_select on public.post_comments for select
  using (author_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker())
         or (hidden_at is null and private.post_readable(post_id)));
create policy post_comments_write on public.post_comments for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

create policy poll_votes_select on public.poll_votes for select
  using (user_id = (select auth.uid()) or (select private.is_worker()));
create policy poll_votes_write on public.poll_votes for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

create policy follows_select on public.follows for select
  using (follower_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy follows_write on public.follows for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

-- Messages: only the two people in the conversation. Not even the team reads them.
create policy conversations_select on public.conversations for select
  using (exists (select 1 from public.conversation_members m where m.conversation_id = conversations.id and m.user_id = (select auth.uid()))
         or (select private.is_worker()));
create policy conversations_write on public.conversations for all
  using ((select private.is_worker())) with check ((select private.is_worker()));
create policy conversation_members_select on public.conversation_members for select
  using (user_id = (select auth.uid()) or (select private.is_worker()));
create policy conversation_members_write on public.conversation_members for all
  using ((select private.is_worker())) with check ((select private.is_worker()));
create policy messages_select on public.messages for select
  using (exists (select 1 from public.conversation_members m where m.conversation_id = messages.conversation_id and m.user_id = (select auth.uid()))
         or (select private.is_worker()));
create policy messages_write on public.messages for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

create policy post_reports_select on public.post_reports for select
  using (reporter_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy post_reports_write on public.post_reports for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

revoke all on public.company_verifications, public.posts, public.post_reactions, public.post_comments, public.poll_votes,
  public.follows, public.conversations, public.conversation_members, public.messages, public.post_reports
  from public, anon, authenticated;
grant select on public.company_verifications, public.posts, public.post_comments to anon;
grant select on public.company_verifications, public.post_reactions, public.post_comments, public.poll_votes, public.follows,
  public.conversations, public.conversation_members, public.messages, public.post_reports to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant all on public.company_verifications, public.posts, public.post_reactions, public.post_comments, public.poll_votes,
  public.follows, public.conversations, public.conversation_members, public.messages, public.post_reports to service_role;

-- Post pictures: one public bucket, 2 MB, jpg/png/webp, each person writes only under their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy post_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'post-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy post_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'post-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

-- The feed. scope: 'all' (newest), 'following' (identities and sector communities I follow),
-- 'top' (most reactions and comments in the last 7 days). Filters: sector, kind, one company, one
-- organization, one person, a search word, or a single post. Paged by p_before (created_at).
create or replace function public.social_feed(
  p_scope text default 'all', p_sector text default null, p_kind text default null,
  p_company uuid default null, p_org uuid default null, p_person uuid default null,
  p_q text default null, p_before timestamptz default null, p_limit int default 20, p_post uuid default null)
returns table (
  id uuid, actor_kind text, actor jsonb, kind text, body text, link_url text, image_path text, sectors text[],
  role_id uuid, role_title text, opportunity_id uuid, opportunity_slug text, opportunity_title_ar text, opportunity_title_en text,
  event_at timestamptz, event_place text, poll_options text[], poll_counts int[], my_vote int,
  visibility text, reaction_count int, comment_count int, reactions jsonb, my_reaction text,
  created_at timestamptz, edited_at timestamptz, is_mine boolean, following boolean, hidden boolean)
language sql stable security definer set search_path = '' as $$
  with v as (select auth.uid() as uid, nullif(btrim(left(coalesce(p_q, ''), 80)), '') as q),
  mine as (
    select f.target_kind, f.target_id from public.follows f where f.follower_id = (select uid from v)
  )
  select p.id, p.actor_kind,
         private.actor_card(p.actor_kind, p.company_id, p.organization_id, p.author_id),
         p.kind, p.body, p.link_url, p.image_path, p.sectors,
         p.role_id, r.title, p.opportunity_id, o.slug, o.title_ar, o.title_en,
         p.event_at, p.event_place, p.poll_options,
         case when p.poll_options is null then null else
           (select array_agg((select count(*)::int from public.poll_votes v where v.post_id = p.id and v.option = i - 1) order by i)
              from generate_series(1, cardinality(p.poll_options)) i) end,
         (select v.option::int from public.poll_votes v where v.post_id = p.id and v.user_id = (select uid from v)),
         p.visibility, p.reaction_count, p.comment_count,
         coalesce((select jsonb_object_agg(x.kind, x.n) from (select pr.kind, count(*) n from public.post_reactions pr
                    where pr.post_id = p.id group by pr.kind) x), '{}'::jsonb),
         (select pr.kind from public.post_reactions pr where pr.post_id = p.id and pr.user_id = (select uid from v)),
         p.created_at, p.edited_at, p.author_id = (select uid from v),
         exists (select 1 from mine m where m.target_kind || ':' || m.target_id
                 = private.actor_follow_key(p.actor_kind, p.company_id, p.organization_id, p.author_id)),
         p.hidden_at is not null
    from public.posts p
    left join public.equity_roles r on r.id = p.role_id and r.status = 'open' and r.hidden_at is null
    left join public.opportunities o on o.id = p.opportunity_id and o.status = 'published'
   where (p_post is null or p.id = p_post)
     and (
       -- Readers see visible posts of listed identities. The author also sees their own hidden
       -- posts (marked), and the team sees everything when looking at one post.
       (p.hidden_at is null and (p.visibility = 'public' or (select uid from v) is not null)
        and private.actor_listed(p.actor_kind, p.company_id, p.organization_id, p.author_id))
       or p.author_id = (select uid from v)
       or (p_post is not null and private.is_operator()))
     and (p_sector is null or p_sector = any(p.sectors)
          or (p.actor_kind = 'company' and exists (select 1 from public.companies c where c.id = p.company_id and p_sector = any(c.sectors))))
     and (p_kind is null or p.kind = p_kind)
     and (p_company is null or p.company_id = p_company)
     and (p_org is null or p.organization_id = p_org)
     and (p_person is null or (p.author_id = p_person and p.actor_kind in ('investor','talent')))
     and ((select q from v) is null or p.body ilike '%' || replace(replace(replace((select q from v), '\', '\\'), '%', '\%'), '_', '\_') || '%')
     and (p_before is null or p.created_at < p_before)
     and (p_scope <> 'following' or p.author_id = (select uid from v) or exists (
            select 1 from mine m
             where (m.target_kind || ':' || m.target_id) = private.actor_follow_key(p.actor_kind, p.company_id, p.organization_id, p.author_id)
                or (m.target_kind = 'sector' and m.target_id = any(p.sectors))
                or (m.target_kind = 'sector' and p.actor_kind = 'company'
                    and exists (select 1 from public.companies c where c.id = p.company_id and m.target_id = any(c.sectors)))))
     and (p_scope <> 'top' or p.created_at > now() - interval '7 days')
   order by case when p_scope = 'top' then p.reaction_count + 2 * p.comment_count else 0 end desc, p.created_at desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Comments on a post the viewer may read, oldest first.
create or replace function public.post_comments_of(p_post uuid)
returns table (id uuid, actor jsonb, body text, created_at timestamptz, is_mine boolean, can_delete boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, private.actor_card(c.actor_kind, c.company_id, c.organization_id, c.author_id), c.body, c.created_at,
         c.author_id = auth.uid(),
         c.author_id = auth.uid() or private.is_operator()
           or exists (select 1 from public.posts p where p.id = c.post_id and p.author_id = auth.uid())
    from public.post_comments c
   where c.post_id = p_post and private.post_readable(p_post)
     and (c.hidden_at is null or c.author_id = auth.uid())
   order by c.created_at
   limit 300;
$$;

-- Followers, posts and whether I follow, for a company, organization, person or sector.
create or replace function public.social_stats(p_kind text, p_id text)
returns table (followers int, posts int, following boolean)
language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from public.follows f where f.target_kind = p_kind and f.target_id = p_id),
         (select count(*)::int from public.posts p where p.hidden_at is null and p.visibility = 'public' and case p_kind
            when 'company' then p.company_id::text = p_id
            when 'organization' then p.organization_id::text = p_id
            when 'person' then p.author_id::text = p_id and p.actor_kind in ('investor','talent')
            when 'sector' then p_id = any(p.sectors)
            else false end),
         exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.target_kind = p_kind and f.target_id = p_id);
$$;

-- The identities the signed-in person can post as.
create or replace function public.my_social_identities()
returns table (actor_kind text, company_id uuid, organization_id uuid, card jsonb)
language sql stable security definer set search_path = '' as $$
  select 'company', c.id, null::uuid, private.actor_card('company', c.id, null, auth.uid())
    from public.companies c where c.owner_id = auth.uid() and c.status = 'active'
  union all
  select 'organization', null, m.organization_id, private.actor_card('organization', null, m.organization_id, auth.uid())
    from public.organization_members m where m.user_id = auth.uid()
  union all
  select 'investor', null, null, private.actor_card('investor', null, null, auth.uid())
    from public.investor_profiles i where i.user_id = auth.uid() and i.status = 'approved'
  union all
  select 'talent', null, null, private.actor_card('talent', null, null, auth.uid())
    from public.talent_profiles t where t.user_id = auth.uid() and t.hidden_at is null
  union all
  select 'team', null, null, private.actor_card('team', null, null, auth.uid())
   where private.is_operator();
$$;

-- A person's public card (investor or talent who posted), or nothing.
create or replace function public.member_card(p_user uuid)
returns table (card jsonb, city text, country text)
language sql stable security definer set search_path = '' as $$
  select coalesce(
           case when exists (select 1 from public.posts p where p.author_id = p_user and p.actor_kind = 'investor' and p.hidden_at is null)
                then private.actor_card('investor', null, null, p_user) end,
           private.actor_card('talent', null, null, p_user)),
         coalesce(i.city, t.city), coalesce(i.country, t.country)
    from (select p_user as id) x
    left join public.investor_profiles i on i.user_id = x.id and i.status = 'approved'
    left join public.talent_profiles t on t.user_id = x.id and t.hidden_at is null
   where private.person_is_public(p_user);
$$;

-- An organization's public page: name, kind, country, description, and its open programs count.
create or replace function public.organization_page(p_slug text)
returns table (id uuid, slug text, name text, kind text, country text, description text, website text, open_programs int)
language sql stable security definer set search_path = '' as $$
  select o.id, o.slug, o.name, o.kind::text, o.country, o.description, o.website,
         (select count(*)::int from public.opportunities x where x.organization_id = o.id and x.status = 'published' and x.deadline >= current_date)
    from public.organizations o where o.slug = p_slug;
$$;

-- Sector communities with their member and recent post counts.
create or replace function public.communities()
returns table (slug text, name_ar text, name_en text, members int, posts_30d int, companies int, joined boolean)
language sql stable security definer set search_path = '' as $$
  select s.slug, s.name_ar, s.name_en,
         (select count(*)::int from public.follows f where f.target_kind = 'sector' and f.target_id = s.slug),
         (select count(*)::int from public.posts p where p.hidden_at is null and p.visibility = 'public'
            and p.created_at > now() - interval '30 days'
            and (s.slug = any(p.sectors) or (p.actor_kind = 'company'
                 and exists (select 1 from public.companies c where c.id = p.company_id and s.slug = any(c.sectors))))),
         (select count(*)::int from public.companies c where c.is_public and c.status = 'active' and s.slug = any(c.sectors)),
         exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.target_kind = 'sector' and f.target_id = s.slug)
    from public.sectors s
   order by s.sort_order, s.slug;
$$;

-- Who to follow: listed startups (sharing my sectors first), organizations and people who post,
-- that I do not follow yet.
create or replace function public.suggested_follows(p_limit int default 6)
returns table (target_kind text, target_id text, card jsonb, reason text)
language sql stable security definer set search_path = '' as $$
  with my_sectors as (
    select unnest(c.sectors) s from public.companies c where c.owner_id = auth.uid()
    union select unnest(t.sectors) from public.talent_profiles t where t.user_id = auth.uid()
    union select unnest(i.sectors) from public.investor_profiles i where i.user_id = auth.uid()
    union select f.target_id from public.follows f where f.follower_id = auth.uid() and f.target_kind = 'sector'
  ), candidates as (
    select 'company'::text k, c.id::text tid, private.actor_card('company', c.id, null, null) card,
           case when exists (select 1 from my_sectors m where m.s = any(c.sectors)) then 'same_sector' else 'new' end reason,
           (case when exists (select 1 from my_sectors m where m.s = any(c.sectors)) then 2 else 0 end)
             + (case when exists (select 1 from public.posts p where p.company_id = c.id and p.created_at > now() - interval '30 days') then 1 else 0 end) score,
           c.created_at at_
      from public.companies c
     where c.is_public and c.status = 'active' and c.owner_id is distinct from auth.uid()
    union all
    select 'organization', o.id::text, private.actor_card('organization', null, o.id, null), 'organization', 1, o.created_at
      from public.organizations o
     where not exists (select 1 from public.organization_members m where m.organization_id = o.id and m.user_id = auth.uid())
       and exists (select 1 from public.organization_members m where m.organization_id = o.id)
    union all
    select 'person', u.author_id::text, private.actor_card(u.actor_kind, null, null, u.author_id), u.actor_kind, 1, max(u.created_at)
      from public.posts u
     where u.actor_kind in ('investor','talent') and u.hidden_at is null and u.author_id is distinct from auth.uid()
       and private.actor_listed(u.actor_kind, null, null, u.author_id)
     group by u.author_id, u.actor_kind
  )
  select k, tid, card, reason from candidates c
   where not exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.target_kind = c.k and f.target_id = c.tid)
   order by score desc, at_ desc
   limit least(greatest(coalesce(p_limit, 6), 1), 20);
$$;

-- ---------------------------------------------------------------------------
-- Acting
-- ---------------------------------------------------------------------------

-- Follow or unfollow. Returns true when now following.
create or replace function public.toggle_follow(p_kind text, p_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_target uuid;
  v_me jsonb; v_name_ar text; v_name_en text; v_recent int;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.follows where follower_id = v_uid and target_kind = p_kind and target_id = p_id) then
    delete from public.follows where follower_id = v_uid and target_kind = p_kind and target_id = p_id;
    return false;
  end if;

  if p_kind = 'sector' then
    if not exists (select 1 from public.sectors s where s.slug = p_id) then raise exception 'not found'; end if;
  else
    if p_id !~ '^[0-9a-f-]{36}$' then raise exception 'not found'; end if;
    v_target := p_id::uuid;
    if p_kind = 'company' then
      if not private.actor_listed('company', v_target, null, null) then raise exception 'not found'; end if;
      if exists (select 1 from public.companies c where c.id = v_target and c.owner_id = v_uid) then raise exception 'own'; end if;
    elsif p_kind = 'organization' then
      if not exists (select 1 from public.organizations o where o.id = v_target) then raise exception 'not found'; end if;
    elsif p_kind = 'person' then
      if v_target = v_uid then raise exception 'own'; end if;
      if not private.person_is_public(v_target) then raise exception 'not found'; end if;
    else
      raise exception 'not found';
    end if;
  end if;

  select count(*) into v_recent from public.follows where follower_id = v_uid and created_at > now() - interval '1 day';
  if v_recent >= 200 then raise exception 'too many requests'; end if;

  insert into public.follows (follower_id, target_kind, target_id) values (v_uid, p_kind, p_id);

  if p_kind <> 'sector' then
    v_me := private.person_card(v_uid);
    v_name_ar := private.card_name(v_me, 'ar');
    v_name_en := private.card_name(v_me, 'en');
    insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
    select r, 'social_follow', v_name_ar || ' بدأ يتابعكم',
           'هيشوف منشوراتكم الجاية في الصفحة الرئيسية بتاعته.',
           v_name_en || ' started following you', 'They will see your next posts in their feed.',
           '/feed'
      from private.actor_recipients(case p_kind when 'person' then 'investor' else p_kind end,
                                    case when p_kind = 'company' then v_target end,
                                    case when p_kind = 'organization' then v_target end,
                                    case when p_kind = 'person' then v_target end) r
     where r <> v_uid
       -- One follow notice per person per day is enough.
       and not exists (select 1 from public.notifications n where n.user_id = r and n.kind = 'social_follow'
                        and n.title_ar = v_name_ar || ' بدأ يتابعكم' and n.created_at > now() - interval '1 day');
  end if;
  return true;
end $$;

-- React to a post (one reaction per person). The same kind again, or null, removes it.
create or replace function public.react_to_post(p_post uuid, p_kind text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_old text;
  p public.posts;
  v_me jsonb; v_ar text; v_en text;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if p_kind is not null and p_kind not in ('clap','insight','support','collab') then raise exception 'bad reaction'; end if;
  if not private.post_readable(p_post) then raise exception 'not found'; end if;
  select * into p from public.posts where id = p_post;
  if p.hidden_at is not null then raise exception 'not found'; end if;
  select kind into v_old from public.post_reactions where post_id = p_post and user_id = v_uid;
  if p_kind is null or p_kind = v_old then
    delete from public.post_reactions where post_id = p_post and user_id = v_uid;
    return null;
  end if;
  insert into public.post_reactions (post_id, user_id, kind) values (p_post, v_uid, p_kind)
  on conflict (post_id, user_id) do update set kind = excluded.kind, created_at = now();

  -- "I want to work with you" is a warm lead: tell the author's side who raised their hand.
  if p_kind = 'collab' and v_old is distinct from 'collab' and p.author_id <> v_uid then
    v_me := private.person_card(v_uid);
    v_ar := private.card_name(v_me, 'ar');
    v_en := private.card_name(v_me, 'en');
    insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
    select r, 'social_collab', v_ar || ' عايز يتعاون معاكم',
           'ضغط "عايز أتعاون" على منشوركم. ابعتله رسالة من صفحة المنشور لو الفكرة تناسبكم.',
           v_en || ' wants to work with you',
           'They tapped "Let''s collaborate" on your post. Send them a message from the post if it fits.',
           '/posts/' || p.id
      from private.actor_recipients(p.actor_kind, p.company_id, p.organization_id, p.author_id) r
     where r <> v_uid;
  end if;
  return p_kind;
end $$;

-- Vote in a post's poll (one vote per person; voting again changes it).
create or replace function public.vote_in_poll(p_post uuid, p_option int)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.posts;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not private.post_readable(p_post) then raise exception 'not found'; end if;
  select * into p from public.posts where id = p_post;
  if p.poll_options is null or p.hidden_at is not null or p_option is null or p_option < 0 or p_option >= cardinality(p.poll_options) then
    raise exception 'bad option';
  end if;
  insert into public.poll_votes (post_id, user_id, option) values (p_post, auth.uid(), p_option)
  on conflict (post_id, user_id) do update set option = excluded.option, created_at = now();
end $$;

-- Comment on a post as one of my identities (or as a plain member).
create or replace function public.add_post_comment(p_post uuid, p_body text, p_actor_kind text default null,
  p_company uuid default null, p_org uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_body text := btrim(left(coalesce(p_body, ''), 1500));
  v_kind text := p_actor_kind; v_company uuid := p_company; v_org uuid := p_org;
  p public.posts; v_id uuid; v_recent int; v_card jsonb; v_ar text; v_en text;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if v_body = '' then raise exception 'empty'; end if;
  if not private.post_readable(p_post) then raise exception 'not found'; end if;
  select * into p from public.posts where id = p_post;
  if p.hidden_at is not null then raise exception 'not found'; end if;
  if v_kind is null then
    select d.kind, d.company_id, d.organization_id into v_kind, v_company, v_org from private.default_actor(v_uid) d;
  end if;
  if not private.can_act_as(v_kind, v_company, v_org) then raise exception 'cannot post as this identity'; end if;
  select count(*) into v_recent from public.post_comments where author_id = v_uid and created_at > now() - interval '1 hour';
  if v_recent >= 60 then raise exception 'too many requests'; end if;

  insert into public.post_comments (post_id, author_id, actor_kind, company_id, organization_id, body)
  values (p_post, v_uid, v_kind, v_company, v_org, v_body) returning id into v_id;

  if p.author_id <> v_uid then
    v_card := private.actor_card(v_kind, v_company, v_org, v_uid);
    v_ar := private.card_name(v_card, 'ar');
    v_en := private.card_name(v_card, 'en');
    insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
    select r, 'social_comment', v_ar || ' علّق على منشوركم', left(v_body, 160),
           v_en || ' commented on your post', left(v_body, 160), '/posts/' || p.id
      from private.actor_recipients(p.actor_kind, p.company_id, p.organization_id, p.author_id) r
     where r <> v_uid
       -- While an earlier comment notice on this post is unread, don't stack another.
       and not exists (select 1 from public.notifications n where n.user_id = r and n.kind = 'social_comment'
                        and n.link = '/posts/' || p.id and n.read_at is null);
  end if;
  return v_id;
end $$;

-- The comment's author, the post's author or the team removes a comment.
create or replace function public.delete_post_comment(p_comment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.post_comments;
begin
  select * into c from public.post_comments where id = p_comment;
  if c.id is null then raise exception 'not found'; end if;
  if not (c.author_id = auth.uid() or private.is_operator()
          or exists (select 1 from public.posts p where p.id = c.post_id and p.author_id = auth.uid())) then
    raise exception 'forbidden';
  end if;
  delete from public.post_comments where id = p_comment;
end $$;

-- Report a post or a comment. Three open reports from different people hide it until the team looks.
create or replace function public.report_content(p_post uuid, p_comment uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_open int; v_recent int;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if (p_post is null) = (p_comment is null) then raise exception 'bad target'; end if;
  if p_reason not in ('spam','abuse','fake','other') then raise exception 'bad reason'; end if;
  if p_post is not null and not private.post_readable(p_post) then raise exception 'not found'; end if;
  if p_comment is not null and not exists (select 1 from public.post_comments c where c.id = p_comment and private.post_readable(c.post_id)) then
    raise exception 'not found';
  end if;
  select count(*) into v_recent from public.post_reports where reporter_id = v_uid and created_at > now() - interval '1 day';
  if v_recent >= 20 then raise exception 'too many requests'; end if;
  insert into public.post_reports (post_id, comment_id, reporter_id, reason, note)
  values (p_post, p_comment, v_uid, p_reason, nullif(btrim(left(coalesce(p_note, ''), 500)), ''))
  on conflict on constraint report_once do nothing;

  select count(distinct reporter_id) into v_open from public.post_reports
   where status = 'open' and post_id is not distinct from p_post and comment_id is not distinct from p_comment;
  if v_open >= 3 then
    perform set_config('tashbek.moderation', 'on', true);
    if p_post is not null then
      update public.posts set hidden_at = coalesce(hidden_at, now()), hidden_reason = coalesce(hidden_reason, 'auto: reports') where id = p_post;
    else
      update public.post_comments set hidden_at = coalesce(hidden_at, now()), hidden_reason = coalesce(hidden_reason, 'auto: reports') where id = p_comment;
    end if;
    perform set_config('tashbek.moderation', 'off', true);
  end if;
end $$;

-- The team hides or shows a post or comment, and closes its open reports.
create or replace function public.operator_moderate(p_kind text, p_id uuid, p_hidden boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_reason text := nullif(btrim(left(coalesce(p_reason, ''), 1000)), '');
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  if p_kind = 'post' then
    update public.posts set hidden_at = case when p_hidden then coalesce(hidden_at, now()) end,
           hidden_reason = case when p_hidden then coalesce(v_reason, hidden_reason) end where id = p_id;
    if not found then raise exception 'not found'; end if;
    update public.post_reports set status = 'resolved', resolved_by = auth.uid(), resolved_at = now()
     where post_id = p_id and status = 'open';
  elsif p_kind = 'comment' then
    update public.post_comments set hidden_at = case when p_hidden then coalesce(hidden_at, now()) end,
           hidden_reason = case when p_hidden then coalesce(v_reason, hidden_reason) end where id = p_id;
    if not found then raise exception 'not found'; end if;
    update public.post_reports set status = 'resolved', resolved_by = auth.uid(), resolved_at = now()
     where comment_id = p_id and status = 'open';
  else
    raise exception 'invalid kind';
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), case when p_hidden then 'hide' else 'unhide' end, p_kind, p_id, null);
end $$;

-- The team's moderation queue: open reports with the reported text.
create or replace function public.operator_social_reports()
returns table (post_id uuid, comment_id uuid, reports int, reasons text[], notes text[], body text, actor jsonb,
  hidden boolean, first_reported_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.post_id, r.comment_id, count(*)::int, array_agg(distinct r.reason), array_remove(array_agg(r.note), null),
         coalesce(p.body, c.body),
         case when p.id is not null then private.actor_card(p.actor_kind, p.company_id, p.organization_id, p.author_id)
              else private.actor_card(c.actor_kind, c.company_id, c.organization_id, c.author_id) end,
         coalesce(p.hidden_at, c.hidden_at) is not null, min(r.created_at)
    from public.post_reports r
    left join public.posts p on p.id = r.post_id
    left join public.post_comments c on c.id = r.comment_id
   where private.is_operator() and r.status = 'open'
   group by r.post_id, r.comment_id, p.id, c.id
   order by min(r.created_at);
$$;

-- The team marks a startup as verified, or takes the mark away.
create or replace function public.operator_set_company_verified(p_company uuid, p_verified boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  if p_verified then
    insert into public.company_verifications (company_id, verified_by, note)
    values (p_company, auth.uid(), nullif(btrim(left(coalesce(p_note, ''), 500)), ''))
    on conflict (company_id) do update set verified_by = excluded.verified_by, note = excluded.note, verified_at = now();
  else
    delete from public.company_verifications where company_id = p_company;
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), case when p_verified then 'verify' else 'unverify' end, 'company', p_company, null);
end $$;

-- ---------------------------------------------------------------------------
-- Direct messages
-- ---------------------------------------------------------------------------

-- Who receives a message sent to a company (its founder), an organization (its first admin) or a
-- person (an investor or talent with a public page). Contact details never leave the database.
create or replace function private.message_recipient(p_kind text, p_id text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid;
begin
  if p_id !~ '^[0-9a-f-]{36}$' then return null; end if;
  if p_kind = 'company' then
    select c.owner_id into v from public.companies c where c.id = p_id::uuid and c.is_public and c.status = 'active' and c.allow_contact;
  elsif p_kind = 'organization' then
    select m.user_id into v from public.organization_members m
     where m.organization_id = p_id::uuid order by (m.role = 'admin') desc, m.created_at limit 1;
  elsif p_kind = 'person' then
    if private.person_is_public(p_id::uuid) then v := p_id::uuid; end if;
  elsif p_kind = 'conversation_user' then
    -- An existing conversation partner (only someone already in a conversation with me).
    select m.user_id into v from public.conversation_members m
      join public.conversation_members me on me.conversation_id = m.conversation_id and me.user_id = auth.uid()
     where m.user_id = p_id::uuid limit 1;
  end if;
  return v;
end $$;

-- Start (or continue) a conversation with a company, organization or person. Returns its id.
create or replace function public.start_conversation(p_kind text, p_id text, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_to uuid := private.message_recipient(p_kind, p_id);
  v_key text; v_conv uuid; v_new int; v_body text := btrim(left(coalesce(p_body, ''), 4000));
  v_me jsonb; v_ar text; v_en text;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if v_to is null then raise exception 'not found'; end if;
  if v_to = v_uid then raise exception 'own'; end if;
  if v_body = '' then raise exception 'empty'; end if;
  v_key := least(v_uid::text, v_to::text) || ':' || greatest(v_uid::text, v_to::text);
  select id into v_conv from public.conversations where pair_key = v_key;
  if v_conv is not null then
    perform public.send_message(v_conv, v_body);
    return v_conv;
  end if;

  select count(*) into v_new from public.conversations where created_by = v_uid and created_at > now() - interval '1 day';
  if v_new >= 20 then raise exception 'too many requests'; end if;

  insert into public.conversations (pair_key, created_by) values (v_key, v_uid) returning id into v_conv;
  insert into public.conversation_members (conversation_id, user_id, accepted, last_read_at)
  values (v_conv, v_uid, true, now()), (v_conv, v_to, false, null);
  insert into public.messages (conversation_id, sender_id, body) values (v_conv, v_uid, v_body);

  v_me := private.person_card(v_uid);
  v_ar := private.card_name(v_me, 'ar');
  v_en := private.card_name(v_me, 'en');
  insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
  values (v_to, 'social_message_request', 'رسالة جديدة من ' || v_ar, left(v_body, 160),
          'New message from ' || v_en, left(v_body, 160), '/messages/' || v_conv);
  return v_conv;
end $$;

-- Send a message in a conversation I am in. Replying accepts a request. Until the other side
-- accepts, the starter can send at most 3 messages; after a decline, none.
create or replace function public.send_message(p_conversation uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  me public.conversation_members; other public.conversation_members;
  v_body text := btrim(left(coalesce(p_body, ''), 4000)); v_id uuid; v_sent int; v_recent int;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if v_body = '' then raise exception 'empty'; end if;
  select * into me from public.conversation_members where conversation_id = p_conversation and user_id = v_uid;
  if me.user_id is null then raise exception 'not found'; end if;
  select * into other from public.conversation_members where conversation_id = p_conversation and user_id <> v_uid;
  if other.declined_at is not null then raise exception 'declined'; end if;
  if not other.accepted then
    select count(*) into v_sent from public.messages where conversation_id = p_conversation and sender_id = v_uid;
    if v_sent >= 3 then raise exception 'waiting for reply'; end if;
  end if;
  select count(*) into v_recent from public.messages where sender_id = v_uid and created_at > now() - interval '1 hour';
  if v_recent >= 120 then raise exception 'too many requests'; end if;

  insert into public.messages (conversation_id, sender_id, body) values (p_conversation, v_uid, v_body) returning id into v_id;
  update public.conversation_members set accepted = true, declined_at = null, last_read_at = now()
   where conversation_id = p_conversation and user_id = v_uid;
  update public.conversations set last_message_at = now() where id = p_conversation;
  return v_id;
end $$;

-- Decline a message request: the other side can't write again in this conversation.
create or replace function public.decline_conversation(p_conversation uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_members set declined_at = now(), last_read_at = now()
   where conversation_id = p_conversation and user_id = auth.uid() and not accepted;
  if not found then raise exception 'not found'; end if;
end $$;

create or replace function public.mark_conversation_read(p_conversation uuid)
returns void language sql security definer set search_path = '' as $$
  update public.conversation_members set last_read_at = now()
   where conversation_id = p_conversation and user_id = auth.uid();
$$;

-- My inbox: the other person's card, the last message, unread count and the request state.
create or replace function public.my_conversations()
returns table (id uuid, other_id uuid, other jsonb, last_body text, last_from_me boolean, last_message_at timestamptz,
  unread int, is_request boolean, waiting_reply boolean, declined boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, o.user_id, private.person_card(o.user_id),
         lm.body, lm.sender_id = auth.uid(), c.last_message_at,
         (select count(*)::int from public.messages x where x.conversation_id = c.id and x.sender_id <> auth.uid()
            and x.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz)),
         not me.accepted and me.declined_at is null,
         not o.accepted and o.declined_at is null,
         me.declined_at is not null or o.declined_at is not null
    from public.conversation_members me
    join public.conversations c on c.id = me.conversation_id
    join public.conversation_members o on o.conversation_id = c.id and o.user_id <> me.user_id
    left join lateral (select x.body, x.sender_id from public.messages x where x.conversation_id = c.id
                        order by x.created_at desc limit 1) lm on true
   where me.user_id = auth.uid() and (me.declined_at is null)
   order by c.last_message_at desc
   limit 200;
$$;

-- Unread messages across all my accepted conversations and open requests (header badge).
create or replace function public.unread_message_count()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.conversation_members me
    join public.messages x on x.conversation_id = me.conversation_id and x.sender_id <> me.user_id
   where me.user_id = auth.uid() and me.declined_at is null
     and x.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz);
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function
  public.social_feed(text, text, text, uuid, uuid, uuid, text, timestamptz, int, uuid), public.post_comments_of(uuid),
  public.social_stats(text, text), public.my_social_identities(), public.member_card(uuid), public.organization_page(text),
  public.communities(), public.suggested_follows(int), public.toggle_follow(text, text), public.react_to_post(uuid, text),
  public.vote_in_poll(uuid, int), public.add_post_comment(uuid, text, text, uuid, uuid), public.delete_post_comment(uuid),
  public.report_content(uuid, uuid, text, text), public.operator_moderate(text, uuid, boolean, text),
  public.operator_social_reports(), public.operator_set_company_verified(uuid, boolean, text),
  public.start_conversation(text, text, text), public.send_message(uuid, text), public.decline_conversation(uuid),
  public.mark_conversation_read(uuid), public.my_conversations(), public.unread_message_count()
  from public;
-- Readable by visitors too.
grant execute on function
  public.social_feed(text, text, text, uuid, uuid, uuid, text, timestamptz, int, uuid), public.post_comments_of(uuid),
  public.social_stats(text, text), public.member_card(uuid), public.organization_page(text), public.communities()
  to anon, authenticated, service_role;
grant execute on function
  public.my_social_identities(), public.suggested_follows(int), public.toggle_follow(text, text), public.react_to_post(uuid, text),
  public.vote_in_poll(uuid, int), public.add_post_comment(uuid, text, text, uuid, uuid), public.delete_post_comment(uuid),
  public.report_content(uuid, uuid, text, text), public.operator_moderate(text, uuid, boolean, text),
  public.operator_social_reports(), public.operator_set_company_verified(uuid, boolean, text),
  public.start_conversation(text, text, text), public.send_message(uuid, text), public.decline_conversation(uuid),
  public.mark_conversation_read(uuid), public.my_conversations(), public.unread_message_count()
  to authenticated, service_role;
revoke execute on function private.message_recipient(text, text), private.actor_card(text, uuid, uuid, uuid),
  private.default_actor(uuid), private.person_card(uuid), private.person_is_public(uuid),
  private.actor_recipients(text, uuid, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The data export now includes the social layer.
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'company', (select to_jsonb(c) - 'owner_id' from public.companies c where c.owner_id = auth.uid()),
    'investor_profile', (select to_jsonb(i) from public.company_investor_profiles i where i.company_id = private.my_company_id()),
    'investor_account', (select to_jsonb(v) - 'reviewed_by' from public.investor_profiles v where v.user_id = auth.uid()),
    'investor_access_requests', (select coalesce(jsonb_agg(jsonb_build_object('company', c.slug, 'status', r.status,
        'message', r.message, 'created_at', r.created_at, 'decided_at', r.decided_at)), '[]')
       from public.investor_access_requests r join public.companies c on c.id = r.company_id
      where r.investor_id = auth.uid()),
    'talent_profile', (select to_jsonb(t) from public.talent_profiles t where t.user_id = auth.uid()),
    'talent_connections', (select coalesce(jsonb_agg(jsonb_build_object('company', c.slug, 'role', r.title,
        'started_by', x.initiated_by, 'status', x.status, 'message', x.message, 'created_at', x.created_at,
        'decided_at', x.decided_at)), '[]')
       from public.talent_connections x join public.companies c on c.id = x.company_id
       left join public.equity_roles r on r.id = x.role_id
      where x.talent_id = auth.uid()),
    'equity_roles', (select coalesce(jsonb_agg(to_jsonb(r) - 'hidden_reason'), '[]')
       from public.equity_roles r where r.company_id = private.my_company_id()),
    'saved_opportunities', (select coalesce(jsonb_agg(jsonb_build_object('opportunity', o.slug, 'saved_at', s.created_at)), '[]')
       from public.saved_opportunities s join public.opportunities o on o.id = s.opportunity_id
      where s.company_id = private.my_company_id()),
    'matches', (select coalesce(jsonb_agg(jsonb_build_object('kind', m.kind, 'score', m.ai_score, 'reason_ar', m.ai_reason_ar,
        'reason_en', m.ai_reason_en, 'state', m.state, 'feedback', m.feedback, 'created_at', m.created_at)), '[]')
       from public.matches m where (m.company_id = private.my_company_id() or m.other_company_id = private.my_company_id())
        and m.passed_gate and m.state <> 'suppressed'),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('title', n.title_ar, 'body', n.body_ar, 'created_at', n.created_at)), '[]')
       from public.notifications n where n.user_id = auth.uid()),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('as', p.actor_kind, 'kind', p.kind, 'body', p.body, 'link', p.link_url,
        'image', p.image_path, 'poll', p.poll_options, 'visibility', p.visibility, 'created_at', p.created_at)), '[]')
       from public.posts p where p.author_id = auth.uid()),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('post', c.post_id, 'body', c.body, 'created_at', c.created_at)), '[]')
       from public.post_comments c where c.author_id = auth.uid()),
    'reactions', (select coalesce(jsonb_agg(jsonb_build_object('post', r.post_id, 'kind', r.kind, 'created_at', r.created_at)), '[]')
       from public.post_reactions r where r.user_id = auth.uid()),
    'poll_votes', (select coalesce(jsonb_agg(jsonb_build_object('post', v.post_id, 'option', v.option)), '[]')
       from public.poll_votes v where v.user_id = auth.uid()),
    'follows', (select coalesce(jsonb_agg(jsonb_build_object('kind', f.target_kind, 'id', f.target_id, 'since', f.created_at)), '[]')
       from public.follows f where f.follower_id = auth.uid()),
    'messages_sent', (select coalesce(jsonb_agg(jsonb_build_object('conversation', m.conversation_id, 'body', m.body, 'sent_at', m.created_at)), '[]')
       from public.messages m where m.sender_id = auth.uid())
  );
$$;

-- Supabase grants execute on new functions to anon directly, so revoking from public is not enough.
-- These all need a signed-in person (they also check auth.uid() themselves).
revoke execute on function
  public.my_social_identities(), public.suggested_follows(int), public.toggle_follow(text, text), public.react_to_post(uuid, text),
  public.vote_in_poll(uuid, int), public.add_post_comment(uuid, text, text, uuid, uuid), public.delete_post_comment(uuid),
  public.report_content(uuid, uuid, text, text), public.operator_moderate(text, uuid, boolean, text),
  public.operator_social_reports(), public.operator_set_company_verified(uuid, boolean, text),
  public.start_conversation(text, text, text), public.send_message(uuid, text), public.decline_conversation(uuid),
  public.mark_conversation_read(uuid), public.my_conversations(), public.unread_message_count()
from anon;
