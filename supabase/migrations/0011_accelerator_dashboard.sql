-- Accelerator dashboard: accelerators (organizations) post and edit their own programs and
-- review the founders who applied to them through Tashbek.
--
-- * An organization is created by the platform team, who also link its members (existing accounts).
-- * Members draft and edit their organization's opportunities. Publishing still goes through the
--   platform team unless the organization has can_publish (publishing starts matching for founders).
-- * Founders apply with their company profile; applications are read and reviewed only by the
--   organization (and the platform team). Founders see that they applied, not the internal review.
-- Additive: existing opportunities keep organization_id = null and behave exactly as before.

create type public.application_status as enum ('new','shortlisted','accepted','rejected');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(name) between 2 and 160),
  website text check (website is null or website ~* '^https?://[^\s]+\.[^\s]+$'),
  can_publish boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index on public.organization_members (user_id);

alter table public.opportunities
  add column organization_id uuid references public.organizations(id) on delete set null,
  add column accepts_applications boolean not null default false,
  add column review_requested_at timestamptz;
create index on public.opportunities (organization_id);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  note text check (note is null or char_length(note) <= 1000),
  status public.application_status not null default 'new',
  review_note text check (review_note is null or char_length(review_note) <= 2000),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (opportunity_id, company_id)
);
create index on public.applications (company_id);
create index on public.applications (opportunity_id, status);

-- ---------------------------------------------------------------------------
-- Helpers (security definer so policies can call them without recursing through RLS)
-- ---------------------------------------------------------------------------
create or replace function private.is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_org is not null and exists (
    select 1 from public.organization_members where organization_id = p_org and user_id = auth.uid());
$$;

create or replace function private.can_review_opportunity(p_opportunity uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_operator() or private.is_worker() or exists (
    select 1 from public.opportunities o
      join public.organization_members m on m.organization_id = o.organization_id
     where o.id = p_opportunity and m.user_id = auth.uid());
$$;

grant execute on function private.is_org_member(uuid), private.can_review_opportunity(uuid) to anon, authenticated, service_role;

create or replace function private.organizations_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.slug := private.unique_slug(new.name, 'organizations');
  else
    new.slug := old.slug;
    new.created_at := old.created_at;
  end if;
  new.website := nullif(btrim(new.website), '');
  new.updated_at := now();
  return new;
end $$;

create trigger organizations_before_write before insert or update on public.organizations
  for each row execute function private.organizations_before_write();

-- ---------------------------------------------------------------------------
-- Opportunities: the same trigger as before, plus the rules for organization members.
-- ---------------------------------------------------------------------------
-- Runs as the caller (security invoker) so current_user tells a member's request apart
-- from internal writes made by security-definer functions.
create or replace function private.opportunities_before_write() returns trigger
language plpgsql set search_path = '' as $$
declare
  by_member boolean := current_user in ('anon', 'authenticated') and not private.is_worker() and not private.is_operator();
  org public.organizations;
begin
  if tg_op = 'INSERT' then
    new.slug := private.unique_slug(coalesce(nullif(new.title_en, ''), new.organizer_name || ' ' || new.type::text), 'opportunities');
    if new.created_by is null then new.created_by := auth.uid(); end if;
  else
    new.slug := old.slug;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;

  if by_member then
    -- Members never move an opportunity between organizations, and it always carries their name.
    if tg_op = 'UPDATE' then new.organization_id := old.organization_id; end if;
    select * into org from public.organizations where id = new.organization_id;
    if org.id is null then raise exception 'organization required'; end if;
    new.organizer_name := org.name;
    if new.organizer_url is null and org.website is not null then new.organizer_url := org.website; end if;
    -- Status: drafts stay drafts until the platform team publishes them, unless the
    -- organization may publish on its own. Closing a live program is always allowed.
    if tg_op = 'INSERT' and new.status <> 'draft' and not org.can_publish then
      new.status := 'draft';
    elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
      if new.status = 'published' and not org.can_publish then
        raise exception 'publishing needs review by the platform team';
      elsif new.status = 'draft' and old.status <> 'draft' then
        raise exception 'a published opportunity cannot go back to draft';
      end if;
    end if;
    new.published_at := case when tg_op = 'UPDATE' then old.published_at else null end;
    new.closed_at := case when tg_op = 'UPDATE' then old.closed_at else null end;
  end if;

  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    if new.deadline <= current_date then
      raise exception 'deadline must be in the future at publish time';
    end if;
    new.published_at := now();
    new.review_requested_at := null;
  end if;
  if new.status = 'closed' and (tg_op = 'INSERT' or old.status <> 'closed') then
    new.closed_at := now();
    new.review_requested_at := null;
  end if;
  if new.location_type = 'online' then
    new.location_country := null;
    new.location_city := null;
  end if;
  if not new.takes_equity then new.equity_percentage := null; end if;
  -- Empty arrays would mean "nothing qualifies"; null is the only way to say "no restriction".
  if cardinality(new.eligible_sectors) = 0 then new.eligible_sectors := null; end if;
  if cardinality(new.eligible_stages) = 0 then new.eligible_stages := null; end if;
  if cardinality(new.eligible_countries) = 0 then new.eligible_countries := null; end if;
  if cardinality(new.eligible_business_models) = 0 then new.eligible_business_models := null; end if;
  if cardinality(new.required_languages) = 0 then new.required_languages := null; end if;
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.applications enable row level security;

create policy organizations_select on public.organizations for select
  using ((select private.is_org_member(id)) or (select private.is_operator()) or (select private.is_worker()));
create policy organizations_write on public.organizations for all
  using ((select private.is_operator()) or (select private.is_worker()))
  with check ((select private.is_operator()) or (select private.is_worker()));

create policy org_members_select on public.organization_members for select
  using (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy org_members_write on public.organization_members for all
  using ((select private.is_operator()) or (select private.is_worker()))
  with check ((select private.is_operator()) or (select private.is_worker()));

-- Opportunities: members also see and write their own organization's rows.
drop policy opportunities_select on public.opportunities;
drop policy opportunities_insert on public.opportunities;
drop policy opportunities_update on public.opportunities;
drop policy opportunities_delete on public.opportunities;

create policy opportunities_select on public.opportunities for select
  using (status = 'published' or (select private.is_operator()) or (select private.is_worker())
         or private.is_org_member(organization_id));
create policy opportunities_insert on public.opportunities for insert
  with check (created_by = (select auth.uid())
              and ((select private.is_operator()) or private.is_org_member(organization_id)));
create policy opportunities_update on public.opportunities for update
  using ((select private.is_operator()) or (select private.is_worker()) or private.is_org_member(organization_id))
  with check ((select private.is_operator()) or (select private.is_worker()) or private.is_org_member(organization_id));
create policy opportunities_delete on public.opportunities for delete
  using ((select private.is_operator()) or (status = 'draft' and private.is_org_member(organization_id)));

-- Applications: read by the organization that owns the opportunity and the platform team.
-- Founders apply, withdraw and list their own through the functions below.
create policy applications_select on public.applications for select
  using (private.can_review_opportunity(opportunity_id));
create policy applications_write on public.applications for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Apply with the company profile. Applying shares the company's profile and contact email
-- with the organization (the form says so).
create or replace function public.apply_to_opportunity(p_opportunity uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  mine uuid := private.my_company_id();
  o public.opportunities;
  c public.companies;
  app_id uuid;
begin
  if mine is null then raise exception 'company required'; end if;
  select * into o from public.opportunities where id = p_opportunity;
  if o.id is null or o.status <> 'published' or not o.accepts_applications then raise exception 'not accepting applications'; end if;
  if o.deadline < (now() at time zone 'Africa/Cairo')::date then raise exception 'deadline passed'; end if;
  select * into c from public.companies where id = mine;
  if c.status <> 'active' then raise exception 'company inactive'; end if;

  insert into public.applications (opportunity_id, company_id, note)
  values (o.id, mine, nullif(btrim(left(p_note, 1000)), ''))
  on conflict (opportunity_id, company_id) do nothing
  returning id into app_id;
  if app_id is null then
    select id into app_id from public.applications where opportunity_id = o.id and company_id = mine;
    return app_id;
  end if;

  -- In-app notice for every member of the organization.
  insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
  select m.user_id, 'application_received',
         'طلب جديد على ' || o.title_ar, c.company_name || ' قدّمت على البرنامج.',
         'New application: ' || coalesce(o.title_en, o.title_ar), c.company_name || ' applied.',
         '/org/opportunities/' || o.id || '/applicants'
    from public.organization_members m where m.organization_id = o.organization_id;
  -- Email hook: once email sending is set up, notify the organization here, e.g.
  -- perform private.enqueue('application_received', jsonb_build_object('application_id', app_id));
  -- (the worker has no handler for this kind yet, so it is not queued).

  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'apply', 'opportunity', o.id, jsonb_build_object('company_id', mine));
  return app_id;
end $$;

-- A founder can withdraw while the organization has not acted on the application.
create or replace function public.withdraw_application(p_opportunity uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare mine uuid := private.my_company_id();
begin
  if mine is null then raise exception 'company required'; end if;
  delete from public.applications where opportunity_id = p_opportunity and company_id = mine and status = 'new';
  return found;
end $$;

create or replace function public.my_applications()
returns table (opportunity_id uuid, applied_at timestamptz, withdrawable boolean)
language sql stable security definer set search_path = '' as $$
  select a.opportunity_id, a.created_at, a.status = 'new' from public.applications a
   where a.company_id = private.my_company_id() order by a.created_at desc;
$$;

-- Applicants of one opportunity with the profile fields an accelerator screens on.
create or replace function public.org_applicants(p_opportunity uuid)
returns table (
  application_id uuid, status public.application_status, note text, review_note text, applied_at timestamptz,
  reviewed_at timestamptz, company_id uuid, company_name text, slug text, logo_url text, website text, one_liner text,
  country text, city text, founded_year int, stage public.company_stage, sectors text[], business_model text[],
  team_size public.team_size, legal_status public.legal_status, revenue_status public.revenue_band,
  funding_raised public.funding_band, currently_raising boolean, needs text[], customer_description text,
  founder_name text, founder_role text, contact_email text, phone text, is_public boolean, completeness int
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_review_opportunity(p_opportunity) then raise exception 'forbidden'; end if;
  return query
  select a.id, a.status, a.note, a.review_note, a.created_at, a.reviewed_at, c.id, c.company_name, c.slug, c.logo_url,
         c.website, c.one_liner, c.country, c.city, c.founded_year, c.stage, c.sectors, c.business_model, c.team_size,
         c.legal_status, c.revenue_status, c.funding_raised, c.currently_raising, c.needs, c.customer_description,
         c.founder_name, c.founder_role, c.contact_email, c.phone, c.is_public, c.completeness
    from public.applications a join public.companies c on c.id = a.company_id
   where a.opportunity_id = p_opportunity
   order by a.created_at desc;
end $$;

create or replace function public.review_application(p_application uuid, p_status public.application_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.applications;
begin
  select * into a from public.applications where id = p_application;
  if a.id is null or not private.can_review_opportunity(a.opportunity_id) then raise exception 'forbidden'; end if;
  update public.applications
     set status = p_status, review_note = nullif(btrim(left(p_note, 2000)), ''),
         reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
   where id = p_application;
  -- Founders are not told about a review yet; a decision email would hook in here once email works.
end $$;

-- A member asks the platform team to publish a draft.
create or replace function public.request_opportunity_review(p_opportunity uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.opportunities;
begin
  select * into o from public.opportunities where id = p_opportunity;
  if o.id is null or not private.is_org_member(o.organization_id) then raise exception 'forbidden'; end if;
  if o.status <> 'draft' then raise exception 'only drafts can be sent for review'; end if;
  if o.deadline <= current_date then raise exception 'deadline must be in the future at publish time'; end if;
  update public.opportunities set review_requested_at = now() where id = p_opportunity;
end $$;

revoke execute on function public.apply_to_opportunity(uuid, text), public.withdraw_application(uuid), public.my_applications(),
  public.org_applicants(uuid), public.review_application(uuid, public.application_status, text),
  public.request_opportunity_review(uuid) from public, anon;
grant execute on function public.apply_to_opportunity(uuid, text), public.withdraw_application(uuid), public.my_applications(),
  public.org_applicants(uuid), public.review_application(uuid, public.application_status, text),
  public.request_opportunity_review(uuid) to authenticated;
