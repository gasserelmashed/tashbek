-- Tashbek V1 schema (PRD: Data model).
-- One person, many role facets. Organizations share one table with a type discriminator.
-- Rules the PRD asks to enforce in the database, not only in forms, are marked [PRD].
-- Enum labels match the app's taxonomy ids exactly, so no mapping layer is needed.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- Enums ---------------------------------------------------------------------
create type public.role_facet as enum ('founder', 'builder', 'advisor', 'investor', 'program_staff');
create type public.org_type as enum ('startup', 'accelerator', 'incubator', 'fund', 'angel-group');
create type public.stage as enum ('idea', 'prototype', 'pre-revenue', 'early-revenue', 'growth');
create type public.opportunity_type as enum ('co-founder', 'equity-contributor', 'revenue-share', 'advisor', 'program', 'partnership');
create type public.opportunity_status as enum ('draft', 'published', 'closed', 'expired');
create type public.intro_status as enum ('pending', 'accepted', 'declined', 'expired');
create type public.application_stage as enum ('new', 'reviewing', 'in_conversation', 'trial', 'agreed', 'declined');
create type public.verification_kind as enum ('email', 'phone', 'government_id', 'company_registration', 'history');

-- People --------------------------------------------------------------------
-- A profile can exist before its owner signs up (pre-seeded, claimable), so the
-- link to Supabase Auth is a nullable column rather than the primary key.
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  handle text unique not null check (handle ~ '^[a-z0-9-]{3,40}$'),
  full_name text not null,
  headline text,
  bio text,
  country text,
  timezone text,
  languages text[] not null default '{}',
  skills text[] not null default '{}',
  sectors text[] not null default '{}',
  archetype text,
  stage_preference public.stage[] not null default '{}',
  portfolio jsonb not null default '[]',
  locale text not null default 'en' check (locale in ('en', 'ar')),
  -- Denormalised trust and accountability stats, maintained by jobs.
  verification_tier smallint not null default 0 check (verification_tier between 0 and 4),
  completed_collaborations integer not null default 0,
  response_rate numeric(4, 3) not null default 1 check (response_rate between 0 and 1),
  median_reply_hours integer not null default 24,
  inbound_load integer not null default 0,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- One row per facet. Role-specific fields live in JSON rather than parallel tables. [PRD]
create table public.role_profiles (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.role_facet not null,
  terms_json jsonb,          -- builder/advisor: hoursPerWeek, equityMin/Max, needsCash, earliestStart, commitment, compensation[]
  compatibility_json jsonb,  -- hoursPerWeek, runwayMonths, riskTolerance, decisionStyle, exitHorizonYears
  created_at timestamptz not null default now(),
  primary key (profile_id, role)
);

-- The current user's profile id, for use in policies.
create or replace function public.current_profile_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.profiles where auth_user_id = auth.uid()
$$;

-- Organizations -------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9-]{2,60}$'),
  type public.org_type not null,
  name text not null,
  tagline text,
  country text not null,
  city text,
  sector text,
  stage public.stage,
  -- founded, model, fundingStatus, traction, needs[], milestones[], program{}, fund{}
  details_json jsonb not null default '{}',
  verified boolean not null default false,    -- denormalised from verifications
  claimed boolean not null default true,      -- false for profiles pre-seeded from public sources
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index organizations_search on public.organizations using gin ((name || ' ' || coalesce(tagline, '')) gin_trgm_ops);

create table public.memberships (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  role text not null,
  equity_pct numeric(6, 3) check (equity_pct between 0 and 100),
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  primary key (profile_id, org_id)
);

create or replace function public.is_member(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.org_id = org and m.profile_id = public.current_profile_id())
$$;

-- Opportunities -------------------------------------------------------------
-- Belongs to an organization, never to a user. [PRD]
create table public.opportunities (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  org_id uuid not null references public.organizations (id) on delete cascade,
  type public.opportunity_type not null,
  status public.opportunity_status not null default 'draft',
  title text not null,
  archetype text not null,
  summary text not null,
  skills text[] not null default '{}',
  remote_ok boolean not null default false,
  terms jsonb,
  questions jsonb not null default '[]',
  applicant_count integer not null default 0,
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  -- Cannot publish without a complete terms payload. [PRD]
  constraint published_requires_terms check (
    status <> 'published' or (
      terms ?& array['equityMin', 'equityMax', 'vestingMonths', 'cliffMonths', 'hoursPerWeek', 'commitment', 'compensation', 'cashComponent']
      and (terms ->> 'equityMin')::numeric >= 0
      and (terms ->> 'equityMax')::numeric >= (terms ->> 'equityMin')::numeric
      and (terms ->> 'equityMax')::numeric <= 100
      and (terms ->> 'hoursPerWeek')::numeric > 0
      and published_at is not null
      and expires_at is not null
    )
  )
);

-- Staged disclosure lives in its own table so it can never leak through a table-level grant.
create table public.opportunity_private (
  opportunity_id text primary key references public.opportunities (id) on delete cascade,
  gated_detail text not null
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  opportunity_id text not null references public.opportunities (id) on delete cascade,
  applicant_id uuid not null references public.profiles (id) on delete cascade,
  stage public.application_stage not null default 'new',
  answers jsonb not null default '[]',
  decline_reason text,
  created_at timestamptz not null default now(),
  unique (opportunity_id, applicant_id),
  constraint decline_needs_reason check (stage <> 'declined' or decline_reason is not null) -- [PRD]
);

-- Intro requests always expire; expiry is a scheduled job so credits return reliably. [PRD]
create table public.intro_requests (
  id uuid primary key default gen_random_uuid(),
  from_profile uuid not null references public.profiles (id) on delete cascade,
  to_profile uuid not null references public.profiles (id) on delete cascade,
  opportunity_id text references public.opportunities (id) on delete set null,
  message text not null check (char_length(message) >= 80),
  answers jsonb not null default '[]',
  nda_acknowledged_at timestamptz,
  status public.intro_status not null default 'pending',
  expires_at timestamptz not null default now() + interval '7 days',
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  check (from_profile <> to_profile)
);
create unique index one_open_request_per_opportunity on public.intro_requests (from_profile, opportunity_id) where status in ('pending', 'accepted');

create table public.disclosure_access_log (
  id bigint generated always as identity primary key,
  opportunity_id text not null references public.opportunities (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  viewed_at timestamptz not null default now()
);

-- Messaging -----------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  intro_request_id uuid unique references public.intro_requests (id),
  created_at timestamptz not null default now()
);
create table public.conversation_members (
  conversation_id uuid references public.conversations (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete cascade,
  primary key (conversation_id, profile_id)
);
create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id),
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);

-- Matching: precomputed, reasons retained for evaluation -------------------
create table public.match_suggestions (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  opportunity_id text not null references public.opportunities (id) on delete cascade,
  score smallint not null,
  reasons jsonb not null,
  feedback text,
  computed_at timestamptz not null default now(),
  unique (profile_id, opportunity_id)
);

-- Trust ---------------------------------------------------------------------
-- Append-only: a revocation is a new row, never an update. [PRD]
create table public.verifications (
  id bigint generated always as identity primary key,
  subject_profile uuid references public.profiles (id),
  subject_org uuid references public.organizations (id),
  kind public.verification_kind not null,
  verified boolean not null,
  evidence_ref text,
  decided_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check ((subject_profile is null) <> (subject_org is null))
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  target text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.forbid_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only', tg_table_name;
end $$;
create trigger verifications_append_only before update or delete on public.verifications
  for each row execute function public.forbid_mutation();
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function public.forbid_mutation();

-- Deal layer (modelled now, built in V1.5–V2) ---------------------------------
create table public.engagements (
  id uuid primary key default gen_random_uuid(),
  application_id uuid unique not null references public.applications (id),
  trial_scope text,
  trial_ends_at timestamptz,
  status text not null default 'trial' check (status in ('trial', 'agreed', 'closed')),
  created_at timestamptz not null default now()
);
create table public.agreements (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.engagements (id),
  template_slug text not null,
  jurisdiction text not null,
  terms jsonb not null,
  signed_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.contributions (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.engagements (id),
  milestone text not null,
  evidence_url text,
  logged_by uuid not null references public.profiles (id),
  confirmed_by uuid references public.profiles (id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create or replace function public.contributions_lock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.confirmed_at is not null then
    raise exception 'confirmed contributions are immutable';
  end if;
  return coalesce(new, old);
end $$;
create trigger contributions_immutable before update or delete on public.contributions
  for each row execute function public.contributions_lock(); -- [PRD]

-- Row-level security ---------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.role_profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_private enable row level security;
alter table public.applications enable row level security;
alter table public.intro_requests enable row level security;
alter table public.disclosure_access_log enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.match_suggestions enable row level security;
alter table public.verifications enable row level security;
alter table public.audit_log enable row level security;
alter table public.engagements enable row level security;
alter table public.agreements enable row level security;
alter table public.contributions enable row level security;

-- Public directory data. Contact details are never stored on profiles.
create policy "profiles are public" on public.profiles for select using (deleted_at is null);
create policy "own profile insert" on public.profiles for insert to authenticated with check (auth_user_id = (select auth.uid()));
create policy "own profile update" on public.profiles for update to authenticated using (auth_user_id = (select auth.uid()));

create policy "role profiles are public" on public.role_profiles for select using (true);
create policy "own role profiles" on public.role_profiles for all to authenticated
  using (profile_id = (select public.current_profile_id())) with check (profile_id = (select public.current_profile_id()));

create policy "orgs are public" on public.organizations for select using (deleted_at is null);
create policy "members update org" on public.organizations for update to authenticated using (public.is_member(id));

create policy "memberships are public" on public.memberships for select using (true);

create policy "published opportunities are public" on public.opportunities for select
  using (status = 'published' or public.is_member(org_id));
create policy "members insert opportunities" on public.opportunities for insert to authenticated with check (public.is_member(org_id));
create policy "members update opportunities" on public.opportunities for update to authenticated using (public.is_member(org_id));

create policy "members or accepted requesters read gated detail" on public.opportunity_private for select to authenticated
  using (
    exists (select 1 from public.opportunities o where o.id = opportunity_id and public.is_member(o.org_id))
    or exists (select 1 from public.intro_requests r
               where r.opportunity_id = opportunity_private.opportunity_id
                 and r.from_profile = (select public.current_profile_id()) and r.status = 'accepted')
  );
create policy "members write gated detail" on public.opportunity_private for all to authenticated
  using (exists (select 1 from public.opportunities o where o.id = opportunity_id and public.is_member(o.org_id)))
  with check (exists (select 1 from public.opportunities o where o.id = opportunity_id and public.is_member(o.org_id)));

create policy "applicant or poster sees application" on public.applications for select to authenticated
  using (applicant_id = (select public.current_profile_id())
         or exists (select 1 from public.opportunities o where o.id = opportunity_id and public.is_member(o.org_id)));

-- Intro requests are created only through request_intro(), which meters credits.
create policy "parties see intro requests" on public.intro_requests for select to authenticated
  using ((select public.current_profile_id()) in (from_profile, to_profile));

create policy "founder sees access log" on public.disclosure_access_log for select to authenticated
  using (exists (select 1 from public.opportunities o where o.id = opportunity_id and public.is_member(o.org_id)));

create policy "members read conversation" on public.conversation_members for select to authenticated
  using (profile_id = (select public.current_profile_id()));
create policy "members read conversations" on public.conversations for select to authenticated
  using (exists (select 1 from public.conversation_members c where c.conversation_id = id and c.profile_id = (select public.current_profile_id())));
create policy "members read messages" on public.messages for select to authenticated
  using (exists (select 1 from public.conversation_members c where c.conversation_id = messages.conversation_id and c.profile_id = (select public.current_profile_id())));
create policy "members send messages" on public.messages for insert to authenticated
  with check (sender_id = (select public.current_profile_id())
              and exists (select 1 from public.conversation_members c where c.conversation_id = messages.conversation_id and c.profile_id = (select public.current_profile_id())));

create policy "own suggestions" on public.match_suggestions for select to authenticated using (profile_id = (select public.current_profile_id()));

create policy "subject reads own verifications" on public.verifications for select to authenticated
  using (subject_profile = (select public.current_profile_id()) or public.is_member(subject_org));
-- audit_log, engagements, agreements, contributions: no client policies yet (service role only).

-- Trust stats and verification flags are set by jobs and admins only, never by the user.
create or replace function public.protect_system_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.role()) in ('authenticated', 'anon') then
    if tg_table_name = 'profiles' and (
         new.verification_tier is distinct from old.verification_tier
      or new.completed_collaborations is distinct from old.completed_collaborations
      or new.response_rate is distinct from old.response_rate
      or new.median_reply_hours is distinct from old.median_reply_hours
      or new.inbound_load is distinct from old.inbound_load
      or new.auth_user_id is distinct from old.auth_user_id) then
      raise exception 'system-managed columns cannot be changed';
    end if;
    if tg_table_name = 'organizations' and (new.verified is distinct from old.verified or new.claimed is distinct from old.claimed) then
      raise exception 'system-managed columns cannot be changed';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles for each row execute function public.protect_system_columns();
create trigger organizations_protect before update on public.organizations for each row execute function public.protect_system_columns();

-- New profiles start with zeroed trust stats whatever the client sends.
create or replace function public.reset_profile_stats() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.role()) in ('authenticated', 'anon') then
    new.verification_tier := 0; new.completed_collaborations := 0; new.response_rate := 1;
    new.median_reply_hours := 24; new.inbound_load := 0;
  end if;
  return new;
end $$;
create trigger profiles_reset_stats before insert on public.profiles for each row execute function public.reset_profile_stats();

-- Write paths (security definer, validated) --------------------------------

-- Creates a startup and makes the caller its founder.
create or replace function public.create_startup(p_name text, p_slug text, p_tagline text, p_country text, p_city text, p_sector text, p_stage public.stage)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.current_profile_id();
  org uuid;
begin
  if me is null then raise exception 'create your profile first'; end if;
  insert into public.organizations (slug, type, name, tagline, country, city, sector, stage)
  values (p_slug, 'startup', p_name, p_tagline, p_country, p_city, p_sector, p_stage)
  returning id into org;
  insert into public.memberships (profile_id, org_id, role, position) values (me, org, 'Founder', 0);
  insert into public.role_profiles (profile_id, role) values (me, 'founder') on conflict do nothing;
  return org;
end $$;

-- Sends an intro request: 5 credits a calendar month, declined/expired requests refund. [PRD]
create or replace function public.request_intro(p_opportunity text, p_message text, p_answers jsonb, p_nda boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.current_profile_id();
  recipient uuid;
  used integer;
  rid uuid;
begin
  if me is null then raise exception 'create your profile first'; end if;
  if not p_nda then raise exception 'confidentiality acknowledgement required'; end if;
  select count(*) into used from public.intro_requests
    where from_profile = me and created_at >= date_trunc('month', now()) and status in ('pending', 'accepted');
  if used >= 5 then raise exception 'no intro credits left this month'; end if;
  select m.profile_id into recipient
    from public.opportunities o join public.memberships m on m.org_id = o.org_id
    where o.id = p_opportunity and o.status = 'published'
    order by m.position limit 1;
  if recipient is null then raise exception 'opportunity not found'; end if;
  insert into public.intro_requests (from_profile, to_profile, opportunity_id, message, answers, nda_acknowledged_at)
  values (me, recipient, p_opportunity, p_message, coalesce(p_answers, '[]'), now())
  returning id into rid;
  update public.opportunities set applicant_count = applicant_count + 1 where id = p_opportunity;
  return rid;
end $$;

-- The recipient accepts or declines. Accepting opens a conversation.
create or replace function public.respond_intro(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.current_profile_id();
  r public.intro_requests;
  conv uuid;
begin
  select * into r from public.intro_requests where id = p_request and to_profile = me and status = 'pending' for update;
  if not found then raise exception 'request not found'; end if;
  update public.intro_requests
    set status = case when p_accept then 'accepted'::public.intro_status else 'declined'::public.intro_status end, responded_at = now()
    where id = p_request;
  if p_accept then
    insert into public.conversations (intro_request_id) values (p_request) returning id into conv;
    insert into public.conversation_members values (conv, r.from_profile), (conv, r.to_profile);
  end if;
end $$;

-- Scheduled: close requests with no reply after 7 days (the credit returns by not counting). [PRD]
create or replace function public.expire_intro_requests() returns integer
language sql security definer set search_path = '' as $$
  with x as (update public.intro_requests set status = 'expired' where status = 'pending' and expires_at < now() returning 1)
  select count(*)::integer from x
$$;

revoke execute on function public.expire_intro_requests() from public, anon, authenticated;
revoke execute on function public.create_startup(text, text, text, text, text, text, public.stage) from public, anon;
revoke execute on function public.request_intro(text, text, jsonb, boolean) from public, anon;
revoke execute on function public.respond_intro(uuid, boolean) from public, anon;
grant execute on function public.create_startup(text, text, text, text, text, text, public.stage) to authenticated;
grant execute on function public.request_intro(text, text, jsonb, boolean) to authenticated;
grant execute on function public.respond_intro(uuid, boolean) to authenticated;
