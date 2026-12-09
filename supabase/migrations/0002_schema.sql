-- Opportunity Matching Platform V0: data model.
-- Enums are native types so the database rejects bad values rather than trusting the form.

create type public.user_role as enum ('founder','operator');
create type public.company_stage as enum ('idea','prototype','pre_revenue','early_revenue','growth');
create type public.legal_status as enum ('not_registered','in_progress','registered');
create type public.team_size as enum ('1','2_5','6_10','11_25','26_50','over_50');
create type public.revenue_band as enum ('none','under_10k','10k_100k','100k_1m','over_1m');
create type public.funding_band as enum ('none','under_50k','50k_250k','250k_1m','1m_5m','over_5m');
create type public.opportunity_type as enum ('competition','accelerator','incubator','grant','expo','conference','bootcamp','fellowship','other');
create type public.opportunity_status as enum ('draft','published','closed');
create type public.location_type as enum ('online','in_person','hybrid');
create type public.match_kind as enum ('opportunity','company');
create type public.match_state as enum ('generated','suppressed','sent','viewed','saved','dismissed');

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Settings the database itself needs (site URL for the cron ping, hash of the worker secret).
-- Values are written outside migrations so no secret ever lands in git.
create table private.app_settings (
  key text primary key,
  value text not null
);

-- ---------------------------------------------------------------------------
-- Core tables (as specified, plus the few columns the pipeline needs to be inspectable)
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role public.user_role not null default 'founder',
  locale text not null default 'ar' check (locale in ('ar','en')),
  email text,
  -- notification preferences (/settings/notifications)
  notify_opportunity_matches boolean not null default true,
  notify_company_matches boolean not null default true,
  notify_deadline_reminders boolean not null default true,
  notify_weekly_digest boolean not null default true,
  email_cap_per_week int not null default 3 check (email_cap_per_week between 1 and 3),
  marketing_unsubscribed_at timestamptz,
  is_seed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.sectors (
  slug text primary key,
  name_ar text not null,
  name_en text not null,
  sort_order int not null default 0
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  slug text not null unique,
  company_name text not null check (char_length(company_name) between 2 and 100),
  logo_url text,
  website text check (website is null or website ~* '^https?://[^\s]+\.[^\s]+$'),
  country text not null check (country ~ '^[A-Z]{2}$'),
  city text check (city is null or char_length(city) <= 100),
  founded_year int,
  legal_status public.legal_status not null,
  registration_country text check (registration_country is null or registration_country ~ '^[A-Z]{2}$'),
  team_size public.team_size not null,
  one_liner text not null check (char_length(one_liner) <= 140),
  sectors text[] not null check (cardinality(sectors) between 1 and 3),
  business_model text[] not null check (cardinality(business_model) between 1 and 2
    and business_model <@ array['b2b','b2c','b2b2c','marketplace','saas','hardware','services','deeptech']),
  stage public.company_stage not null,
  customer_description text not null check (char_length(customer_description) <= 200),
  target_markets text[] not null check (cardinality(target_markets) between 1 and 5),
  revenue_status public.revenue_band not null,
  funding_raised public.funding_band not null,
  currently_raising boolean not null default false,
  needs text[] not null check (cardinality(needs) between 1 and 4 and needs <@ array['funding','co_founder','technical_talent',
    'commercial_talent','mentorship','customers','distribution_partner','technical_partner','workspace','legal_support','market_entry','visibility']),
  needs_detail text check (needs_detail is null or char_length(needs_detail) <= 300),
  what_we_offer text check (what_we_offer is null or char_length(what_we_offer) <= 200),
  languages text[] not null check (cardinality(languages) >= 1 and languages <@ array['ar','en','fr']),
  founder_name text not null check (char_length(founder_name) between 2 and 100),
  founder_role text not null check (char_length(founder_role) between 1 and 100),
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or char_length(phone) <= 40),
  is_public boolean not null default true,
  allow_contact boolean not null default true,
  consent_opportunity_emails boolean not null default true,
  consent_company_matches boolean not null default false,
  consent_privacy_at timestamptz not null,
  completeness int not null default 0,
  status text not null default 'active' check (status in ('active','inactive')),
  matching_enabled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint registration_country_when_registered check (legal_status <> 'registered' or registration_country is not null)
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  created_by uuid not null references public.profiles(id),
  title_ar text not null check (char_length(title_ar) between 2 and 160),
  title_en text check (title_en is null or char_length(title_en) <= 160),
  type public.opportunity_type not null,
  organizer_name text not null check (char_length(organizer_name) between 2 and 160),
  organizer_url text check (organizer_url is null or organizer_url ~* '^https?://'),
  description_ar text not null check (char_length(description_ar) between 1 and 5000),
  description_en text check (description_en is null or char_length(description_en) <= 5000),
  application_url text not null check (application_url ~* '^https?://[^\s]+\.[^\s]+'),
  deadline date not null,
  starts_on date,
  location_type public.location_type not null,
  location_country text check (location_country is null or location_country ~ '^[A-Z]{2}$'),
  location_city text,
  cost_to_apply text not null default 'free' check (cost_to_apply in ('free','paid')),
  benefit_types text[] not null check (cardinality(benefit_types) >= 1 and benefit_types <@ array['cash_grant','equity_investment',
    'in_kind','workspace','mentorship','training','market_access','visibility','credits']),
  benefit_amount_band text check (benefit_amount_band is null or benefit_amount_band in ('none','under_10k','10k_50k','50k_250k','over_250k')),
  takes_equity boolean not null default false,
  equity_percentage text,
  -- Eligibility: null means "no restriction on this dimension".
  eligible_sectors text[] check (eligible_sectors is null or cardinality(eligible_sectors) >= 1),
  eligible_stages text[] check (eligible_stages is null or (cardinality(eligible_stages) >= 1
    and eligible_stages <@ array['idea','prototype','pre_revenue','early_revenue','growth'])),
  eligible_countries text[] check (eligible_countries is null or cardinality(eligible_countries) >= 1),
  eligible_business_models text[] check (eligible_business_models is null or (cardinality(eligible_business_models) >= 1
    and eligible_business_models <@ array['b2b','b2c','b2b2c','marketplace','saas','hardware','services','deeptech'])),
  max_company_age_years int check (max_company_age_years is null or max_company_age_years between 0 and 50),
  requires_legal_registration boolean not null default false,
  max_funding_raised public.funding_band,
  max_revenue public.revenue_band,
  min_team_size public.team_size,
  max_team_size public.team_size,
  required_languages text[] check (required_languages is null or (cardinality(required_languages) >= 1
    and required_languages <@ array['ar','en','fr'])),
  eligibility_notes text check (eligibility_notes is null or char_length(eligibility_notes) <= 2000),
  status public.opportunity_status not null default 'draft',
  published_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint location_when_not_online check (location_type = 'online' or location_country is not null),
  constraint equity_percentage_when_equity check (not takes_equity or coalesce(btrim(equity_percentage), '') <> '')
);

-- One row per matching run so the inspector can show the cutoff and funnel of every run.
create table public.match_runs (
  id uuid primary key default gen_random_uuid(),
  trigger text not null,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  eligible_count int not null default 0,
  sent_to_ai int not null default 0,
  cutoff_rule_score numeric,
  passed_gate int not null default 0,
  suppressed int not null default 0,
  errors int not null default 0,
  status text not null default 'running' check (status in ('running','done','failed')),
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  kind public.match_kind not null,
  -- Nullable so an account deletion anonymises history instead of deleting it.
  company_id uuid references public.companies(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  other_company_id uuid references public.companies(id) on delete set null,
  run_id uuid references public.match_runs(id) on delete set null,
  rule_score numeric,
  ai_score int check (ai_score is null or ai_score between 1 and 5),
  ai_reason_ar text,
  ai_reason_en text,
  ai_suggestion_ar text,
  ai_first_step_ar text,
  ai_concern text,
  ai_error text,
  is_competitor boolean not null default false,
  passed_gate boolean not null default false,
  state public.match_state not null default 'generated',
  feedback text check (feedback is null or feedback in ('useful','not_useful')),
  model_version text,
  anonymized_at timestamptz,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  viewed_at timestamptz,
  constraint match_target_present check (
    (kind = 'opportunity' and other_company_id is null and (opportunity_id is not null or anonymized_at is not null))
    or (kind = 'company' and opportunity_id is null)
  )
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid references public.matches(id) on delete cascade,
  kind text not null,
  title_ar text not null,
  body_ar text not null,
  title_en text,
  body_en text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.saved_opportunities (
  company_id uuid not null references public.companies(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  reminder_7_sent_at timestamptz,
  reminder_2_sent_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (company_id, opportunity_id)
);

create table public.email_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  to_email text,
  template text not null,
  subject text not null,
  provider_id text,
  status text not null,
  error text,
  opened_at timestamptz,
  sent_at timestamptz not null default now()
);

create table public.audit_log (
  id bigserial primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  detail jsonb,
  created_at timestamptz not null default now()
);

-- Postgres-backed queue so retries and failures are inspectable.
create table public.job_queue (
  id bigserial primary key,
  kind text not null,
  payload jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  attempts int not null default 0,
  run_after timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

-- Onboarding autosave: each completed step is written here, so a refresh loses nothing.
create table public.company_drafts (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  step int not null default 1,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table private.rate_limits (
  bucket text not null,
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, key, window_start)
);

create table private.scheduler_runs (
  name text not null,
  period_key text not null,
  created_at timestamptz not null default now(),
  primary key (name, period_key)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index on public.companies using gin (sectors);
create index on public.companies using gin (needs);
create index on public.companies (country, stage) where status = 'active';
create index on public.opportunities (status, deadline);
create index on public.opportunities using gin (eligible_sectors);
create unique index matches_opportunity_pair on public.matches (company_id, opportunity_id) where kind = 'opportunity';
create unique index matches_company_pair on public.matches (least(company_id, other_company_id), greatest(company_id, other_company_id))
  where kind = 'company';
create index on public.matches (opportunity_id);
create index on public.matches (other_company_id);
create index on public.matches (created_at desc);
create index on public.notifications (user_id, read_at);
create index on public.email_log (user_id, sent_at desc);
create index on public.job_queue (status, run_after);
create index on public.audit_log (entity_id);
