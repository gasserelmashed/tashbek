-- Investor accounts: investors join Tashbek, browse startups, and see a company's investor data only
-- when the company allows it.
--
-- * investor_profiles: one row per account that wants to invest (angel, VC, family office...). The
--   investor writes it; the platform team reviews it. Only an approved ("verified") investor can ask
--   companies for their data. Private: the investor, operators and the worker read it; a company sees
--   the profile of an investor who asked it for access (public.my_investor_access_requests).
-- * investor_access_requests: a verified investor asks one company for its investor data. The company
--   owner approves, declines or later revokes. Nothing is shared until the company says yes.
-- * company_investor_profiles.share_with_verified_investors: a company may instead open its investor
--   data to every verified investor. Off by default; the company switches it on.
-- Tashbek never moves money: this is visibility and introductions only.
-- Additive: no existing row or policy loses access.

create type public.investor_kind as enum
  ('angel','angel_network','vc','family_office','corporate_vc','accelerator_fund','government_fund','other');
create type public.investor_status as enum ('pending','approved','rejected');
create type public.investor_access_status as enum ('pending','approved','declined','revoked');

create table public.investor_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 120),
  kind public.investor_kind not null,
  firm_name text check (firm_name is null or char_length(firm_name) <= 160),
  title text check (title is null or char_length(title) <= 120),
  website text check (website is null or website ~* '^https?://[^\s]+\.[^\s]+$'),
  linkedin_url text check (linkedin_url is null or linkedin_url ~* '^https?://[^\s]+\.[^\s]+$'),
  country text not null check (country ~ '^[A-Z]{2}$'),
  city text check (city is null or char_length(city) <= 80),
  bio text check (bio is null or char_length(bio) <= 1500),
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),

  -- What they invest in. All optional; empty means "open to anything".
  ticket_currency text not null default 'USD' check (ticket_currency in
    ('EGP','USD','EUR','GBP','SAR','AED','KWD','QAR','BHD','OMR','JOD','MAD','TND','NGN','KES')),
  ticket_min numeric(20,2) check (ticket_min is null or ticket_min >= 0),
  ticket_max numeric(20,2) check (ticket_max is null or ticket_max >= 0),
  rounds text[] not null default '{}' check (rounds <@ array['pre_seed','seed','bridge','series_a','series_b_plus']),
  sectors text[] not null default '{}' check (cardinality(sectors) <= 12),
  geographies text[] not null default '{}'
    check (cardinality(geographies) <= 25 and array_to_string(geographies, ',') ~ '^([A-Z]{2}(,|$))*$'),
  instruments text[] not null default '{}'
    check (instruments <@ array['equity','safe','convertible_note','revenue_based','debt','grant']),
  investments_count int check (investments_count is null or investments_count between 0 and 100000),
  portfolio text check (portfolio is null or char_length(portfolio) <= 1500),
  thesis text check (thesis is null or char_length(thesis) <= 1500),

  -- Review by the platform team. Only operators (and the worker) change these.
  status public.investor_status not null default 'pending',
  decision_note text check (decision_note is null or char_length(decision_note) <= 2000),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ticket_range check (ticket_min is null or ticket_max is null or ticket_min <= ticket_max)
);
create index on public.investor_profiles (status, created_at desc);

comment on table public.investor_profiles is
  'Investor accounts. Private: the investor, operators, the worker; companies see requesters via my_investor_access_requests().';

create table public.investor_access_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  investor_id uuid not null references public.investor_profiles(user_id) on delete cascade,
  status public.investor_access_status not null default 'pending',
  message text check (message is null or char_length(message) <= 600),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (company_id, investor_id)
);
create index on public.investor_access_requests (investor_id, created_at desc);
create index on public.investor_access_requests (company_id, status);

alter table public.company_investor_profiles
  add column share_with_verified_investors boolean not null default false;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.is_verified_investor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.investor_profiles where user_id = auth.uid() and status = 'approved');
$$;

-- Can the signed-in investor read this company's investor data? Only a verified investor, only for a
-- public, active company, and only when the company approved their request or shares with all
-- verified investors. Hiding the company, or the investor losing verification, stops access at once.
create or replace function private.investor_can_view(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_company is not null
     and private.is_verified_investor()
     and exists (select 1 from public.companies c where c.id = p_company and c.is_public and c.status = 'active'
                   and c.owner_id <> auth.uid())
     and (exists (select 1 from public.investor_access_requests r
                   where r.company_id = p_company and r.investor_id = auth.uid() and r.status = 'approved')
          or exists (select 1 from public.company_investor_profiles i
                   where i.company_id = p_company and i.share_with_verified_investors));
$$;
grant execute on function private.is_verified_investor(), private.investor_can_view(uuid) to anon, authenticated, service_role;

create or replace function private.investor_profiles_before_write() returns trigger
language plpgsql set search_path = '' as $$
declare v_bad text;
begin
  select s into v_bad from unnest(new.sectors) s where not exists (select 1 from public.sectors x where x.slug = s) limit 1;
  if v_bad is not null then raise exception 'unknown sector %', v_bad; end if;

  if tg_op = 'INSERT' then
    if not (private.is_operator() or private.is_worker()) then
      new.status := 'pending'; new.decision_note := null; new.reviewed_by := null; new.reviewed_at := null;
    end if;
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
    if not (private.is_operator() or private.is_worker()) then
      new.status := old.status; new.decision_note := old.decision_note;
      new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at;
      -- A rejected investor who updates their profile asks for a new review.
      if old.status = 'rejected' then new.status := 'pending'; end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger investor_profiles_before_write before insert or update on public.investor_profiles
  for each row execute function private.investor_profiles_before_write();

-- The platform team hears about every new (or re-submitted) investor profile, in the app.
create or replace function private.notify_investor_application() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and not (old.status = 'rejected' and new.status = 'pending') then return new; end if;
  insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
  select p.id, 'investor_application',
         'طلب مستثمر جديد: ' || new.display_name,
         new.display_name || coalesce(' (' || new.firm_name || ')', '') || ' عايز ينضم كمستثمر. راجع الطلب.',
         'New investor application: ' || new.display_name,
         new.display_name || coalesce(' (' || new.firm_name || ')', '') || ' applied to join as an investor.',
         '/admin/investors'
    from public.profiles p where p.role = 'operator' and not p.is_seed;
  return new;
end $$;
create trigger investor_profiles_notify after insert or update of status on public.investor_profiles
  for each row execute function private.notify_investor_application();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.investor_profiles enable row level security;
alter table public.investor_access_requests enable row level security;

create policy investor_profiles_select on public.investor_profiles for select
  using (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy investor_profiles_insert on public.investor_profiles for insert
  with check (user_id = (select auth.uid()) or (select private.is_worker()));
create policy investor_profiles_update on public.investor_profiles for update
  using (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()))
  with check (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));
create policy investor_profiles_delete on public.investor_profiles for delete
  using (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));

-- Requests: the investor sees their own, the company owner sees requests to their company, the
-- platform team sees all. Every write goes through the functions below (or the worker).
create policy investor_access_select on public.investor_access_requests for select
  using (investor_id = (select auth.uid()) or company_id = (select private.my_company_id())
         or (select private.is_operator()) or (select private.is_worker()));
create policy investor_access_write on public.investor_access_requests for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

revoke all on public.investor_profiles, public.investor_access_requests from public, anon, authenticated;
grant select, insert, update, delete on public.investor_profiles to authenticated;
grant select on public.investor_access_requests to authenticated;
grant all on public.investor_profiles, public.investor_access_requests to service_role;

-- Company investor data: a verified investor the company allowed can now read it too.
drop policy company_investor_profiles_select on public.company_investor_profiles;
create policy company_investor_profiles_select on public.company_investor_profiles for select
  using (company_id = (select private.my_company_id()) or (select private.is_operator()) or (select private.is_worker())
         or private.investor_can_view(company_id));

comment on table public.company_investor_profiles is
  'Optional investor data per company. Private: owner, operators, the worker, and verified investors the company allowed (see RLS).';

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- A verified investor asks a company for its investor data. Returns the request's status.
create or replace function public.request_investor_access(p_company uuid, p_message text default null)
returns public.investor_access_status language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.investor_profiles;
  c public.companies;
  r public.investor_access_requests;
  v_msg text := nullif(btrim(left(coalesce(p_message, ''), 600)), '');
  v_recent int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into v_inv from public.investor_profiles where user_id = auth.uid();
  if v_inv.user_id is null or v_inv.status <> 'approved' then raise exception 'not a verified investor'; end if;
  select * into c from public.companies where id = p_company;
  if c.id is null or not c.is_public or c.status <> 'active' then raise exception 'company not found'; end if;
  if c.owner_id = auth.uid() then raise exception 'own company'; end if;

  select * into r from public.investor_access_requests where company_id = p_company and investor_id = auth.uid() for update;
  if r.id is not null and r.status in ('pending','approved') then return r.status; end if;
  if r.id is not null and r.decided_at > now() - interval '30 days' then raise exception 'recently declined'; end if;

  select count(*) into v_recent from public.investor_access_requests
   where investor_id = auth.uid() and created_at > now() - interval '1 day';
  if v_recent >= 30 then raise exception 'too many requests'; end if;

  if r.id is not null then
    update public.investor_access_requests set status = 'pending', message = v_msg, created_at = now(), decided_at = null
     where id = r.id;
  else
    insert into public.investor_access_requests (company_id, investor_id, message) values (p_company, auth.uid(), v_msg);
  end if;

  insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
  values (c.owner_id, 'investor_access_request',
          'مستثمر طالب يشوف بيانات ' || c.company_name,
          v_inv.display_name || coalesce(' (' || v_inv.firm_name || ')', '') || ' طلب يشوف بيانات المستثمرين بتاعة شركتك. وافق أو ارفض من تبويب بيانات المستثمرين.',
          'An investor asked to see ' || c.company_name || '''s investor data',
          v_inv.display_name || coalesce(' (' || v_inv.firm_name || ')', '') || ' asked to see your investor data. Approve or decline it in the investor data tab.',
          '/settings/company/investors#access');
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'request_access', 'company', p_company, null);
  return 'pending'::public.investor_access_status;
end $$;

-- The company owner decides: approve (from pending, declined or revoked), decline (pending), revoke (approved).
create or replace function public.decide_investor_access(p_request uuid, p_status public.investor_access_status)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.investor_access_requests;
  c public.companies;
begin
  select * into r from public.investor_access_requests where id = p_request for update;
  if r.id is null or r.company_id is distinct from private.my_company_id() then raise exception 'forbidden'; end if;
  if not ((p_status = 'approved' and r.status <> 'approved')
       or (p_status = 'declined' and r.status = 'pending')
       or (p_status = 'revoked' and r.status = 'approved')) then
    raise exception 'invalid change';
  end if;
  update public.investor_access_requests set status = p_status, decided_at = now() where id = r.id;
  select * into c from public.companies where id = r.company_id;
  if p_status = 'approved' then
    insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
    values (r.investor_id, 'investor_access_approved',
            c.company_name || ' وافقت على طلبك',
            'تقدر دلوقتي تشوف بيانات المستثمرين بتاعة ' || c.company_name || '.',
            c.company_name || ' approved your request',
            'You can now see ' || c.company_name || '''s investor data.',
            '/companies/' || c.slug);
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'investor_access_' || p_status::text, 'company', r.company_id, jsonb_build_object('investor_id', r.investor_id));
end $$;

-- For the company owner: who asked for access, with the investor's profile.
create or replace function public.my_investor_access_requests()
returns table (
  id uuid, status public.investor_access_status, message text, created_at timestamptz, decided_at timestamptz,
  investor_id uuid, display_name text, kind public.investor_kind, firm_name text, title text, website text, linkedin_url text,
  country text, city text, bio text, contact_email text, ticket_currency text, ticket_min numeric, ticket_max numeric,
  rounds text[], sectors text[], geographies text[], instruments text[], investments_count int, portfolio text, thesis text,
  investor_verified boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.status, r.message, r.created_at, r.decided_at,
         i.user_id, i.display_name, i.kind, i.firm_name, i.title, i.website, i.linkedin_url,
         i.country, i.city, i.bio, i.contact_email, i.ticket_currency, i.ticket_min, i.ticket_max,
         i.rounds, i.sectors, i.geographies, i.instruments, i.investments_count, i.portfolio, i.thesis,
         i.status = 'approved'
    from public.investor_access_requests r
    join public.investor_profiles i on i.user_id = r.investor_id
   where r.company_id = private.my_company_id()
   order by (r.status = 'pending') desc, r.created_at desc;
$$;

-- What a verified investor (with access) also sees from the main company profile.
create or replace function public.investor_company_summary(p_company uuid)
returns table (revenue_status public.revenue_band, funding_raised public.funding_band, currently_raising boolean)
language sql stable security definer set search_path = '' as $$
  select c.revenue_status, c.funding_raised, c.currently_raising
    from public.companies c
   where c.id = p_company and (private.investor_can_view(p_company) or c.owner_id = auth.uid() or private.is_operator());
$$;

-- The platform team approves or rejects an investor.
create or replace function public.decide_investor_application(p_user uuid, p_status public.investor_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  update public.investor_profiles
     set status = p_status, decision_note = nullif(btrim(left(coalesce(p_note, ''), 2000)), ''),
         reviewed_by = auth.uid(), reviewed_at = now()
   where user_id = p_user;
  if not found then raise exception 'not found'; end if;
  if p_status = 'approved' then
    insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
    values (p_user, 'investor_approved', 'حسابك كمستثمر اتفعّل',
            'تقدر دلوقتي تتصفح الشركات وتطلب تشوف بيانات المستثمرين بتاعتها.',
            'Your investor account is verified', 'You can now browse startups and ask to see their investor data.',
            '/investor');
  elsif p_status = 'rejected' then
    insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
    values (p_user, 'investor_rejected', 'طلبك كمستثمر محتاج مراجعة',
            'فريق تشبيك مقدرش يأكد حسابك كمستثمر. حدّث بياناتك وابعتها تاني.',
            'Your investor application needs changes', 'The Tashbek team could not verify your investor account. Update your profile to send it again.',
            '/investor/profile');
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'investor_' || p_status::text, 'investor_profile', p_user, null);
end $$;

revoke execute on function public.request_investor_access(uuid, text), public.decide_investor_access(uuid, public.investor_access_status),
  public.my_investor_access_requests(), public.investor_company_summary(uuid),
  public.decide_investor_application(uuid, public.investor_status, text) from public, anon;
grant execute on function public.request_investor_access(uuid, text), public.decide_investor_access(uuid, public.investor_access_status),
  public.my_investor_access_requests(), public.investor_company_summary(uuid),
  public.decide_investor_application(uuid, public.investor_status, text) to authenticated, service_role;

-- The data export now includes the investor profile and the requests the investor made.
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
