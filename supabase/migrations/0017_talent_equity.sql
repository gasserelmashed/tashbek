-- Talent for equity: skilled people who want to join a startup for a share (equity, revenue share or
-- a co-founder seat) instead of a salary, and startups with little cash that can offer a share.
--
-- * talent_profiles: one row per person who signs up as talent. Free and live at once (no review):
--   only signed-in company owners and the platform team can browse it, and contact details stay
--   hidden until the person applies to a role or accepts a company's interest. The platform team can
--   hide a profile.
-- * equity_roles: a company posts a role it will pay for with a share. Open roles of public, active
--   companies are public. The platform team can hide a role.
-- * talent_connections: one row per talent and company (and role, when there is one), in either
--   direction: talent applies to a role, or a company says it is interested in a person. The other
--   side accepts or declines. Whoever starts shares their contact details; the other side's details
--   are shared when they accept.
-- Tashbek never moves money or signs agreements: the two sides agree the terms between themselves.
-- Additive: no existing row or policy loses access.

create table public.talent_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 120),
  headline text check (headline is null or char_length(headline) <= 140),
  primary_role text not null check (primary_role in
    ('engineering','product','design','data','marketing','sales','operations','finance','legal','content','other')),
  skills text[] not null default '{}'
    check (cardinality(skills) <= 20 and coalesce(length(array_to_string(skills, '')), 0) <= 800),
  experience_years int check (experience_years is null or experience_years between 0 and 60),
  availability_hours int check (availability_hours is null or availability_hours between 1 and 80),
  compensation_types text[] not null default '{}'
    check (compensation_types <@ array['equity','revenue_share','cofounder','equity_plus_salary']),
  expectations text check (expectations is null or char_length(expectations) <= 600),
  sectors text[] not null default '{}' check (cardinality(sectors) <= 12),
  work_modes text[] not null default '{}' check (work_modes <@ array['remote','onsite','hybrid']),
  country text not null check (country ~ '^[A-Z]{2}$'),
  city text check (city is null or char_length(city) <= 80),
  bio text check (bio is null or char_length(bio) <= 1500),
  linkedin_url text check (linkedin_url is null or linkedin_url ~* '^https?://[^\s]+\.[^\s]+$'),
  portfolio_url text check (portfolio_url is null or portfolio_url ~* '^https?://[^\s]+\.[^\s]+$'),
  github_url text check (github_url is null or github_url ~* '^https?://[^\s]+\.[^\s]+$'),
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),
  -- The person can pause their profile: companies stop seeing it, their applications stay.
  is_open boolean not null default true,
  -- Only the platform team sets these.
  hidden_at timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.talent_profiles (created_at desc) where is_open and hidden_at is null;

comment on table public.talent_profiles is
  'Talent who will work for a share. Private: the person, operators, the worker. Company owners browse it through public.talent_directory() without contact details.';

create table public.equity_roles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 10 and 3000),
  category text not null check (category in
    ('engineering','product','design','data','marketing','sales','operations','finance','legal','content','other')),
  skills text[] not null default '{}'
    check (cardinality(skills) <= 15 and coalesce(length(array_to_string(skills, '')), 0) <= 600),
  compensation_type text not null check (compensation_type in ('equity','revenue_share','cofounder','equity_plus_salary')),
  equity_min numeric(5,2) check (equity_min is null or (equity_min > 0 and equity_min <= 100)),
  equity_max numeric(5,2) check (equity_max is null or (equity_max > 0 and equity_max <= 100)),
  revenue_share_pct numeric(5,2) check (revenue_share_pct is null or (revenue_share_pct > 0 and revenue_share_pct <= 100)),
  vesting_note text check (vesting_note is null or char_length(vesting_note) <= 300),
  hours_per_week int check (hours_per_week is null or hours_per_week between 1 and 80),
  work_mode text not null default 'remote' check (work_mode in ('remote','onsite','hybrid')),
  city text check (city is null or char_length(city) <= 80),
  status text not null default 'open' check (status in ('open','closed')),
  hidden_at timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint equity_range check (equity_min is null or equity_max is null or equity_min <= equity_max)
);
create index on public.equity_roles (company_id);
create index on public.equity_roles (created_at desc) where status = 'open' and hidden_at is null;

comment on table public.equity_roles is
  'Roles a startup offers for a share instead of a salary. Open roles of public, active companies are public.';

create table public.talent_connections (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  talent_id uuid not null references public.talent_profiles(user_id) on delete cascade,
  role_id uuid references public.equity_roles(id) on delete cascade,
  initiated_by text not null check (initiated_by in ('talent','company')),
  status text not null default 'pending' check (status in ('pending','accepted','declined','withdrawn')),
  message text check (message is null or char_length(message) <= 1000),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  constraint talent_connection_once unique nulls not distinct (company_id, talent_id, role_id)
);
create index on public.talent_connections (talent_id, created_at desc);
create index on public.talent_connections (company_id, status);
create index on public.talent_connections (role_id);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- A company whose roles may be shown: public and active.
create or replace function private.company_is_listed(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.companies c where c.id = p_company and c.is_public and c.status = 'active');
$$;

-- The signed-in person may browse talent: they own an active company, or they are the platform team.
create or replace function private.can_browse_talent() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_operator()
      or exists (select 1 from public.companies c where c.owner_id = auth.uid() and c.status = 'active');
$$;
grant execute on function private.company_is_listed(uuid), private.can_browse_talent() to anon, authenticated, service_role;

create or replace function private.talent_profiles_before_write() returns trigger
language plpgsql set search_path = '' as $$
declare v_bad text;
begin
  select s into v_bad from unnest(new.sectors) s where not exists (select 1 from public.sectors x where x.slug = s) limit 1;
  if v_bad is not null then raise exception 'unknown sector %', v_bad; end if;
  if tg_op = 'INSERT' then
    if not (private.is_operator() or private.is_worker()) then new.hidden_at := null; new.hidden_reason := null; end if;
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
    if not (private.is_operator() or private.is_worker()) then new.hidden_at := old.hidden_at; new.hidden_reason := old.hidden_reason; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger talent_profiles_before_write before insert or update on public.talent_profiles
  for each row execute function private.talent_profiles_before_write();

create or replace function private.equity_roles_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not (private.is_operator() or private.is_worker()) then new.hidden_at := null; new.hidden_reason := null; end if;
  else
    new.id := old.id;
    new.company_id := old.company_id;
    new.created_at := old.created_at;
    if not (private.is_operator() or private.is_worker()) then new.hidden_at := old.hidden_at; new.hidden_reason := old.hidden_reason; end if;
  end if;
  if new.status = 'closed' and (tg_op = 'INSERT' or old.status <> 'closed') then new.closed_at := now(); end if;
  if new.status = 'open' then new.closed_at := null; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger equity_roles_before_write before insert or update on public.equity_roles
  for each row execute function private.equity_roles_before_write();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.talent_profiles enable row level security;
alter table public.equity_roles enable row level security;
alter table public.talent_connections enable row level security;

create policy talent_profiles_select on public.talent_profiles for select
  using (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy talent_profiles_insert on public.talent_profiles for insert
  with check (user_id = (select auth.uid()) or (select private.is_worker()));
create policy talent_profiles_update on public.talent_profiles for update
  using (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()))
  with check (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy talent_profiles_delete on public.talent_profiles for delete
  using (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));

create policy equity_roles_select on public.equity_roles for select
  using ((status = 'open' and hidden_at is null and private.company_is_listed(company_id))
         or company_id = (select private.my_company_id()) or (select private.is_operator()) or (select private.is_worker()));
create policy equity_roles_insert on public.equity_roles for insert
  with check (company_id = (select private.my_company_id()) or (select private.is_worker()));
create policy equity_roles_update on public.equity_roles for update
  using (company_id = (select private.my_company_id()) or (select private.is_operator()) or (select private.is_worker()))
  with check (company_id = (select private.my_company_id()) or (select private.is_operator()) or (select private.is_worker()));
create policy equity_roles_delete on public.equity_roles for delete
  using (company_id = (select private.my_company_id()) or (select private.is_operator()) or (select private.is_worker()));

-- Connections: each side sees its own; every write goes through the functions below (or the worker).
create policy talent_connections_select on public.talent_connections for select
  using (talent_id = (select auth.uid()) or company_id = (select private.my_company_id())
         or (select private.is_operator()) or (select private.is_worker()));
create policy talent_connections_write on public.talent_connections for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

revoke all on public.talent_profiles, public.equity_roles, public.talent_connections from public, anon, authenticated;
grant select, insert, update, delete on public.talent_profiles to authenticated;
grant select on public.equity_roles to anon;
grant select, insert, update, delete on public.equity_roles to authenticated;
grant select on public.talent_connections to authenticated;
grant all on public.talent_profiles, public.equity_roles, public.talent_connections to service_role;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Talent that company owners (and the platform team) can browse: open, not hidden, no contact details.
create or replace function public.talent_directory()
returns table (
  user_id uuid, display_name text, headline text, primary_role text, skills text[], experience_years int,
  availability_hours int, compensation_types text[], expectations text, sectors text[], work_modes text[],
  country text, city text, bio text, linkedin_url text, portfolio_url text, github_url text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.user_id, t.display_name, t.headline, t.primary_role, t.skills, t.experience_years,
         t.availability_hours, t.compensation_types, t.expectations, t.sectors, t.work_modes,
         t.country, t.city, t.bio, t.linkedin_url, t.portfolio_url, t.github_url, t.created_at
    from public.talent_profiles t
   where private.can_browse_talent() and t.is_open and t.hidden_at is null and t.user_id <> auth.uid()
   order by t.updated_at desc
   limit 500;
$$;

-- Talent applies to an open role. Returns the connection's status.
create or replace function public.apply_to_equity_role(p_role uuid, p_message text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_t public.talent_profiles;
  r public.equity_roles;
  c public.companies;
  x public.talent_connections;
  v_msg text := nullif(btrim(left(coalesce(p_message, ''), 1000)), '');
  v_recent int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into v_t from public.talent_profiles where user_id = auth.uid();
  if v_t.user_id is null then raise exception 'no talent profile'; end if;
  if v_t.hidden_at is not null then raise exception 'profile hidden'; end if;
  select * into r from public.equity_roles where id = p_role;
  if r.id is null or r.status <> 'open' or r.hidden_at is not null or not private.company_is_listed(r.company_id) then
    raise exception 'role not found';
  end if;
  select * into c from public.companies where id = r.company_id;
  if c.owner_id = auth.uid() then raise exception 'own company'; end if;

  select * into x from public.talent_connections
   where company_id = r.company_id and talent_id = auth.uid() and role_id = r.id for update;
  -- The company already asked this person about this role: applying is saying yes.
  if x.id is not null and x.status = 'pending' and x.initiated_by = 'company' then
    perform public.respond_talent_connection(x.id, 'accepted');
    return 'accepted';
  end if;
  if x.id is not null and x.status in ('pending','accepted') then return x.status; end if;
  if x.id is not null and x.status = 'declined' and x.decided_at > now() - interval '30 days' then
    raise exception 'recently declined';
  end if;

  select count(*) into v_recent from public.talent_connections
   where talent_id = auth.uid() and initiated_by = 'talent' and created_at > now() - interval '1 day';
  if v_recent >= 20 then raise exception 'too many requests'; end if;

  if x.id is not null then
    update public.talent_connections set status = 'pending', initiated_by = 'talent', message = v_msg,
           created_at = now(), decided_at = null where id = x.id;
  else
    insert into public.talent_connections (company_id, talent_id, role_id, initiated_by, message)
    values (r.company_id, auth.uid(), r.id, 'talent', v_msg);
  end if;

  insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
  values (c.owner_id, 'talent_application',
          'متقدم جديد على دور ' || r.title,
          v_t.display_name || coalesce(' (' || v_t.headline || ')', '') || ' قدّم على الدور. شوف بروفايله ورد عليه.',
          'New applicant for ' || r.title,
          v_t.display_name || coalesce(' (' || v_t.headline || ')', '') || ' applied for this role. See their profile and reply.',
          '/settings/company/roles#people');
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'apply_equity_role', 'equity_role', r.id, null);
  return 'pending';
end $$;

-- A company owner tells a person they are interested, optionally for one of their roles.
create or replace function public.express_talent_interest(p_talent uuid, p_role uuid default null, p_message text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  c public.companies;
  v_t public.talent_profiles;
  r public.equity_roles;
  x public.talent_connections;
  v_msg text := nullif(btrim(left(coalesce(p_message, ''), 1000)), '');
  v_recent int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into c from public.companies where owner_id = auth.uid();
  if c.id is null or c.status <> 'active' then raise exception 'no company'; end if;
  select * into v_t from public.talent_profiles where user_id = p_talent;
  if v_t.user_id is null or not v_t.is_open or v_t.hidden_at is not null or v_t.user_id = auth.uid() then
    raise exception 'talent not found';
  end if;
  if p_role is not null then
    select * into r from public.equity_roles where id = p_role;
    if r.id is null or r.company_id <> c.id then raise exception 'role not found'; end if;
  end if;

  select * into x from public.talent_connections
   where company_id = c.id and talent_id = p_talent and role_id is not distinct from p_role for update;
  -- The person already applied for this role: showing interest is saying yes.
  if x.id is not null and x.status = 'pending' and x.initiated_by = 'talent' then
    perform public.respond_talent_connection(x.id, 'accepted');
    return 'accepted';
  end if;
  if x.id is not null and x.status in ('pending','accepted') then return x.status; end if;
  if x.id is not null and x.status = 'declined' and x.decided_at > now() - interval '30 days' then
    raise exception 'recently declined';
  end if;

  select count(*) into v_recent from public.talent_connections
   where company_id = c.id and initiated_by = 'company' and created_at > now() - interval '1 day';
  if v_recent >= 20 then raise exception 'too many requests'; end if;

  if x.id is not null then
    update public.talent_connections set status = 'pending', initiated_by = 'company', message = v_msg,
           created_at = now(), decided_at = null where id = x.id;
  else
    insert into public.talent_connections (company_id, talent_id, role_id, initiated_by, message)
    values (c.id, p_talent, p_role, 'company', v_msg);
  end if;

  insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
  values (p_talent, 'talent_interest',
          c.company_name || ' مهتمة تشتغل معاك',
          c.company_name || coalesce(' عايزة تكلمك عن دور ' || r.title, ' عايزة تكلمك') || ' مقابل نسبة. وافق أو اعتذر من صفحة المواهب.',
          c.company_name || ' is interested in working with you',
          c.company_name || coalesce(' would like to talk to you about the ' || r.title || ' role', ' would like to talk to you') || ' for a share. Accept or decline on your talent page.',
          '/talent#invitations');
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'talent_interest', 'talent_profile', p_talent, jsonb_build_object('role_id', p_role));
  return 'pending';
end $$;

-- The side that received a connection accepts or declines it; the side that started it can withdraw
-- it while it waits.
create or replace function public.respond_talent_connection(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  x public.talent_connections;
  c public.companies;
  v_t public.talent_profiles;
  v_title text;
  v_is_talent boolean;
  v_is_company boolean;
begin
  select * into x from public.talent_connections where id = p_id for update;
  if x.id is null then raise exception 'forbidden'; end if;
  v_is_talent := x.talent_id = auth.uid();
  v_is_company := x.company_id is not distinct from private.my_company_id();
  if not (v_is_talent or v_is_company) then raise exception 'forbidden'; end if;
  if x.status <> 'pending' then raise exception 'invalid change'; end if;

  if p_status in ('accepted','declined') then
    if not ((x.initiated_by = 'talent' and v_is_company) or (x.initiated_by = 'company' and v_is_talent)) then
      raise exception 'invalid change';
    end if;
  elsif p_status = 'withdrawn' then
    if not ((x.initiated_by = 'talent' and v_is_talent) or (x.initiated_by = 'company' and v_is_company)) then
      raise exception 'invalid change';
    end if;
  else
    raise exception 'invalid change';
  end if;

  update public.talent_connections set status = p_status, decided_at = now() where id = x.id;

  if p_status = 'accepted' then
    select * into c from public.companies where id = x.company_id;
    select * into v_t from public.talent_profiles where user_id = x.talent_id;
    select title into v_title from public.equity_roles where id = x.role_id;
    if x.initiated_by = 'talent' then
      insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
      values (x.talent_id, 'talent_application_accepted',
              c.company_name || ' قبلت طلبك',
              c.company_name || ' عايزة تكمل معاك' || coalesce(' في دور ' || v_title, '') || '. بيانات التواصل بقت ظاهرة عندك.',
              c.company_name || ' accepted your application',
              c.company_name || ' wants to move forward' || coalesce(' on the ' || v_title || ' role', '') || '. Their contact details are now on your talent page.',
              '/talent#applications');
    else
      insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
      values (c.owner_id, 'talent_interest_accepted',
              v_t.display_name || ' وافق يتكلم معاكم',
              v_t.display_name || ' وافق على اهتمامكم. بيانات التواصل بقت ظاهرة في صفحة الأدوار.',
              v_t.display_name || ' accepted your interest',
              v_t.display_name || ' accepted. Their contact details are now on your roles page.',
              '/settings/company/roles#people');
    end if;
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'talent_connection_' || p_status, 'talent_connection', x.id, null);
end $$;

-- For the company owner: every connection with their company, with the person's profile. Contact
-- details only when the person applied or accepted.
create or replace function public.my_company_talent_connections()
returns table (
  id uuid, status text, initiated_by text, message text, created_at timestamptz, decided_at timestamptz,
  role_id uuid, role_title text, talent_id uuid, display_name text, headline text, primary_role text, skills text[],
  experience_years int, availability_hours int, compensation_types text[], expectations text, sectors text[],
  work_modes text[], country text, city text, bio text, linkedin_url text, portfolio_url text, github_url text,
  contact_email text, phone text)
language sql stable security definer set search_path = '' as $$
  select x.id, x.status, x.initiated_by, x.message, x.created_at, x.decided_at,
         x.role_id, r.title, t.user_id, t.display_name, t.headline, t.primary_role, t.skills,
         t.experience_years, t.availability_hours, t.compensation_types, t.expectations, t.sectors,
         t.work_modes, t.country, t.city, t.bio, t.linkedin_url, t.portfolio_url, t.github_url,
         case when (x.initiated_by = 'talent' and x.status in ('pending','accepted')) or x.status = 'accepted' then t.contact_email end,
         case when (x.initiated_by = 'talent' and x.status in ('pending','accepted')) or x.status = 'accepted' then t.phone end
    from public.talent_connections x
    join public.talent_profiles t on t.user_id = x.talent_id
    left join public.equity_roles r on r.id = x.role_id
   where x.company_id = private.my_company_id()
   order by (x.status = 'pending') desc, x.created_at desc;
$$;

-- For the talent: every connection with a company. The company's contact details only when the
-- company reached out or accepted.
create or replace function public.my_talent_connections()
returns table (
  id uuid, status text, initiated_by text, message text, created_at timestamptz, decided_at timestamptz,
  role_id uuid, role_title text, company_id uuid, company_name text, company_slug text, one_liner text,
  founder_name text, contact_email text, phone text)
language sql stable security definer set search_path = '' as $$
  select x.id, x.status, x.initiated_by, x.message, x.created_at, x.decided_at,
         x.role_id, r.title, c.id, c.company_name, c.slug, c.one_liner,
         c.founder_name,
         case when (x.initiated_by = 'company' and x.status in ('pending','accepted')) or x.status = 'accepted' then c.contact_email end,
         case when (x.initiated_by = 'company' and x.status in ('pending','accepted')) or x.status = 'accepted' then c.phone end
    from public.talent_connections x
    join public.companies c on c.id = x.company_id
    left join public.equity_roles r on r.id = x.role_id
   where x.talent_id = auth.uid()
   order by (x.status = 'pending' and x.initiated_by = 'company') desc, x.created_at desc;
$$;

-- The platform team hides or shows a talent profile or a role.
create or replace function public.operator_set_talent_hidden(p_kind text, p_id uuid, p_hidden boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_reason text := nullif(btrim(left(coalesce(p_reason, ''), 1000)), '');
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  if p_kind = 'talent' then
    update public.talent_profiles set hidden_at = case when p_hidden then now() end,
           hidden_reason = case when p_hidden then v_reason end where user_id = p_id;
  elsif p_kind = 'role' then
    update public.equity_roles set hidden_at = case when p_hidden then now() end,
           hidden_reason = case when p_hidden then v_reason end where id = p_id;
  else
    raise exception 'invalid kind';
  end if;
  if not found then raise exception 'not found'; end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), case when p_hidden then 'hide' else 'unhide' end, case when p_kind = 'talent' then 'talent_profile' else 'equity_role' end, p_id, null);
end $$;

revoke execute on function public.talent_directory(), public.apply_to_equity_role(uuid, text),
  public.express_talent_interest(uuid, uuid, text), public.respond_talent_connection(uuid, text),
  public.my_company_talent_connections(), public.my_talent_connections(),
  public.operator_set_talent_hidden(text, uuid, boolean, text) from public, anon;
grant execute on function public.talent_directory(), public.apply_to_equity_role(uuid, text),
  public.express_talent_interest(uuid, uuid, text), public.respond_talent_connection(uuid, text),
  public.my_company_talent_connections(), public.my_talent_connections(),
  public.operator_set_talent_hidden(text, uuid, boolean, text) to authenticated, service_role;

-- The data export now includes the talent profile, the company's roles and both sides' connections.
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
       from public.notifications n where n.user_id = auth.uid())
  );
$$;
