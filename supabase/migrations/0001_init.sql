-- Tashbek V1 schema (PRD: Data model).
-- One user, many role facets. Organizations share one table with a type discriminator.
-- Constraints the PRD asks to enforce in the database, not only in forms, are marked [PRD].

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- Enums ---------------------------------------------------------------------
create type role_facet as enum ('founder', 'builder', 'advisor', 'investor', 'program_staff');
create type org_type as enum ('startup', 'accelerator', 'incubator', 'fund', 'angel_group');
create type stage as enum ('idea', 'prototype', 'pre_revenue', 'early_revenue', 'growth');
create type opportunity_type as enum ('co_founder', 'equity_contributor', 'revenue_share', 'advisor', 'program', 'partnership');
create type opportunity_status as enum ('draft', 'published', 'closed', 'expired');
create type intro_status as enum ('pending', 'accepted', 'declined', 'expired');
create type application_stage as enum ('new', 'reviewing', 'in_conversation', 'trial', 'agreed', 'declined');
create type verification_kind as enum ('email', 'phone', 'government_id', 'company_registration', 'history');

-- People --------------------------------------------------------------------
-- profiles.id = auth.users.id (Supabase Auth)
create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9-]{3,40}$'),
  full_name text not null,
  headline text,
  bio text,
  country text,
  timezone text,
  languages text[] not null default '{}',
  skills text[] not null default '{}',        -- taxonomy ids
  sectors text[] not null default '{}',
  locale text not null default 'en' check (locale in ('en', 'ar')),
  completeness smallint not null default 0 check (completeness between 0 and 100),
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz                       -- soft delete; erasure job purges after retention window
);

-- One row per facet a person adds. Role-specific fields live in terms_json. [PRD]
create table role_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  role role_facet not null,
  terms_json jsonb not null default '{}',      -- hours, equity range, cash need, start, commitment
  compatibility_json jsonb,                    -- hours, runway, risk tolerance, decision style, exit horizon
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

-- Organizations -------------------------------------------------------------
create table organizations (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9-]{2,60}$'),
  type org_type not null,
  name text not null,
  tagline text,
  country text not null,
  city text,
  sector text,
  stage stage,
  details_json jsonb not null default '{}',    -- validated per type in the service layer
  claimed boolean not null default true,       -- false for profiles pre-seeded from public sources
  registry_number text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index organizations_search on organizations using gin ((name || ' ' || coalesce(tagline, '')) gin_trgm_ops);

-- The join that makes everything else work: co-founders, staff, partners.
create table memberships (
  user_id uuid not null references profiles (id) on delete cascade,
  org_id uuid not null references organizations (id) on delete cascade,
  role text not null,                          -- 'founder', 'member', 'program_staff', 'partner'
  equity_pct numeric(6, 3) check (equity_pct between 0 and 100),
  created_at timestamptz not null default now(),
  primary key (user_id, org_id)
);

-- Opportunities -------------------------------------------------------------
-- Belongs to an organization, never to a user. [PRD]
create table opportunities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  type opportunity_type not null,
  status opportunity_status not null default 'draft',
  title text not null,
  archetype text not null,
  summary text not null,                       -- public; the gated detail lives in opportunity_private
  skills text[] not null default '{}',
  remote_ok boolean not null default false,
  terms jsonb,
  questions jsonb not null default '[]',
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  -- An opportunity cannot be published without a complete terms payload. [PRD]
  constraint published_requires_terms check (
    status <> 'published' or (
      terms ?& array['equity_min', 'equity_max', 'vesting_months', 'cliff_months', 'hours_per_week', 'commitment', 'compensation', 'cash_component']
      and (terms ->> 'equity_min')::numeric >= 0
      and (terms ->> 'equity_max')::numeric >= (terms ->> 'equity_min')::numeric
      and (terms ->> 'hours_per_week')::numeric > 0
      and expires_at is not null
    )
  )
);

create table opportunity_private (
  opportunity_id uuid primary key references opportunities (id) on delete cascade,
  gated_detail text not null
);

create table applications (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references opportunities (id) on delete cascade,
  applicant_id uuid not null references profiles (id) on delete cascade,
  stage application_stage not null default 'new',
  answers jsonb not null default '[]',
  decline_reason text,
  created_at timestamptz not null default now(),
  unique (opportunity_id, applicant_id),
  -- Declining requires a reason, which the applicant receives. [PRD]
  constraint decline_needs_reason check (stage <> 'declined' or decline_reason is not null)
);

-- Intro requests: expiry is a scheduled job so credits return reliably. [PRD]
create table intro_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references profiles (id) on delete cascade,
  to_user uuid not null references profiles (id) on delete cascade,
  opportunity_id uuid references opportunities (id) on delete set null,
  message text not null check (char_length(message) >= 80),
  status intro_status not null default 'pending',
  expires_at timestamptz not null default now() + interval '7 days',
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

create table intro_credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles (id) on delete cascade,
  delta smallint not null,                     -- -1 spent, +1 returned on decline/expiry, +N monthly grant
  reason text not null,
  intro_request_id uuid references intro_requests (id),
  created_at timestamptz not null default now()
);

-- Gated-detail access log the founder can see.
create table disclosure_access_log (
  id bigint generated always as identity primary key,
  opportunity_id uuid not null references opportunities (id) on delete cascade,
  viewer_id uuid not null references profiles (id) on delete cascade,
  nda_acknowledged_at timestamptz not null,
  viewed_at timestamptz not null default now()
);

-- Messaging -----------------------------------------------------------------
create table conversations (
  id uuid primary key default gen_random_uuid(),
  intro_request_id uuid unique references intro_requests (id),
  created_at timestamptz not null default now()
);
create table conversation_members (
  conversation_id uuid references conversations (id) on delete cascade,
  user_id uuid references profiles (id) on delete cascade,
  primary key (conversation_id, user_id)
);
create table messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references conversations (id) on delete cascade,
  sender_id uuid not null references profiles (id),
  body text not null,
  created_at timestamptz not null default now()
);

-- Matching (precomputed nightly; reasons retained for evaluation) ------------
create table match_suggestions (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles (id) on delete cascade,
  opportunity_id uuid not null references opportunities (id) on delete cascade,
  score smallint not null,
  reasons jsonb not null,
  feedback text,                               -- 'saved' | 'not_interested:<reason>' | 'requested'
  computed_at timestamptz not null default now(),
  unique (user_id, opportunity_id)
);

-- Trust ---------------------------------------------------------------------
-- Append-only: a revoked verification is a new row, never an update. [PRD]
create table verifications (
  id bigint generated always as identity primary key,
  subject_user uuid references profiles (id),
  subject_org uuid references organizations (id),
  kind verification_kind not null,
  verified boolean not null,                   -- false = revocation
  evidence_ref text,                           -- encrypted storage key; shortest viable retention
  decided_by uuid references profiles (id),
  created_at timestamptz not null default now(),
  check ((subject_user is null) <> (subject_org is null))
);

create table audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  target text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

create or replace function forbid_mutation() returns trigger language plpgsql as $$
begin
  raise exception '% is append-only', tg_table_name;
end $$;

create trigger verifications_append_only before update or delete on verifications
  for each row execute function forbid_mutation();
create trigger audit_log_append_only before update or delete on audit_log
  for each row execute function forbid_mutation();

-- Deal layer (V1.5–V2; modelled now) -----------------------------------------
create table engagements (
  id uuid primary key default gen_random_uuid(),
  application_id uuid unique not null references applications (id),
  trial_scope text,
  trial_ends_at timestamptz,
  status text not null default 'trial' check (status in ('trial', 'agreed', 'closed')),
  created_at timestamptz not null default now()
);

create table agreements (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references engagements (id),
  template_slug text not null,
  jurisdiction text not null,
  terms jsonb not null,
  signed_at timestamptz,
  created_at timestamptz not null default now()
);

create table contributions (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references engagements (id),
  milestone text not null,
  evidence_url text,
  logged_by uuid not null references profiles (id),
  confirmed_by uuid references profiles (id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Immutable once confirmed. [PRD]
create or replace function contributions_lock() returns trigger language plpgsql as $$
begin
  if old.confirmed_at is not null then
    raise exception 'confirmed contributions are immutable';
  end if;
  return new;
end $$;
create trigger contributions_immutable before update or delete on contributions
  for each row execute function contributions_lock();

-- Row-level security ---------------------------------------------------------
-- Policies are code: test that a non-member cannot read gated fields.
alter table profiles enable row level security;
alter table role_profiles enable row level security;
alter table organizations enable row level security;
alter table memberships enable row level security;
alter table opportunities enable row level security;
alter table applications enable row level security;
alter table intro_requests enable row level security;
alter table messages enable row level security;
alter table conversations enable row level security;
alter table conversation_members enable row level security;
alter table verifications enable row level security;

create policy "profiles are public" on profiles for select using (deleted_at is null);
create policy "users edit own profile" on profiles for update using (auth.uid() = id);
create policy "own role profiles" on role_profiles for all using (auth.uid() = user_id);
create policy "orgs are public" on organizations for select using (deleted_at is null);
create policy "members see memberships" on memberships for select using (true);

create policy "published opportunities are public" on opportunities for select
  using (status = 'published' or exists (select 1 from memberships m where m.org_id = opportunities.org_id and m.user_id = auth.uid()));
create policy "members manage opportunities" on opportunities for all
  using (exists (select 1 from memberships m where m.org_id = opportunities.org_id and m.user_id = auth.uid()));

-- Staged disclosure is a separate table, so it can never leak through a table-level grant.
alter table opportunity_private enable row level security;
create policy "members or accepted requesters read gated detail" on opportunity_private for select
  using (
    exists (select 1 from opportunities o join memberships m on m.org_id = o.org_id
            where o.id = opportunity_private.opportunity_id and m.user_id = auth.uid())
    or exists (
      select 1 from intro_requests r
      where r.opportunity_id = opportunity_private.opportunity_id
        and r.from_user = auth.uid() and r.status = 'accepted')
  );
create policy "members write gated detail" on opportunity_private for all
  using (exists (select 1 from opportunities o join memberships m on m.org_id = o.org_id
                 where o.id = opportunity_private.opportunity_id and m.user_id = auth.uid()));

create policy "applicant or poster sees application" on applications for select
  using (applicant_id = auth.uid() or exists (
    select 1 from opportunities o join memberships m on m.org_id = o.org_id
    where o.id = applications.opportunity_id and m.user_id = auth.uid()));

create policy "parties see intro requests" on intro_requests for select using (auth.uid() in (from_user, to_user));
create policy "send intro requests" on intro_requests for insert with check (auth.uid() = from_user);

create policy "members read conversation" on conversation_members for select using (user_id = auth.uid());
create policy "members read messages" on messages for select
  using (exists (select 1 from conversation_members c where c.conversation_id = messages.conversation_id and c.user_id = auth.uid()));
create policy "members send messages" on messages for insert
  with check (sender_id = auth.uid() and exists (select 1 from conversation_members c where c.conversation_id = messages.conversation_id and c.user_id = auth.uid()));

-- Raw verification rows (with evidence references) are visible only to their subject.
create policy "subject reads own verifications" on verifications for select
  using (subject_user = auth.uid() or exists (
    select 1 from memberships m where m.org_id = verifications.subject_org and m.user_id = auth.uid()));

-- Public badges: latest decision per subject and kind, no evidence.
create view public_verification_badges as
  select distinct on (subject_user, subject_org, kind) subject_user, subject_org, kind, verified, created_at
  from verifications
  order by subject_user, subject_org, kind, created_at desc;
grant select on public_verification_badges to anon, authenticated;
