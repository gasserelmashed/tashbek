-- Accelerator onboarding: accelerators apply on their own, the platform team approves them, and
-- people join an accelerator through an email invitation instead of being linked by hand.
--
-- * organization_applications: the public "join as an accelerator" form. Inserted by the server
--   (worker credentials) after validation and rate limiting; read and decided by operators only.
-- * Approving creates the organization and an admin invitation for the contact person.
-- * organization_invites: one row per invitation. Only the SHA-256 of the token is stored; the
--   token itself exists only in the emailed link. An invitation is accepted by the account whose
--   email matches it, so a forwarded link is useless to anyone else.
-- * organization_members.role: admins invite and remove their team; members manage programs.
-- Additive: the operator's existing "create organization / add member" path keeps working, and
-- existing members become admins of their organization.

create type public.org_member_role as enum ('admin','member');
create type public.org_kind as enum ('accelerator','incubator','vc','corporate','university','government','ngo','other');
create type public.org_application_status as enum ('pending','approved','rejected');

alter table public.organization_members add column role public.org_member_role not null default 'member';
update public.organization_members set role = 'admin';

alter table public.organizations
  add column kind public.org_kind,
  add column country text check (country is null or country ~ '^[A-Z]{2}$'),
  add column description text check (description is null or char_length(description) <= 1000);

create table public.organization_applications (
  id uuid primary key default gen_random_uuid(),
  org_name text not null check (char_length(org_name) between 2 and 160),
  kind public.org_kind not null,
  website text check (website is null or website ~* '^https?://[^\s]+\.[^\s]+$'),
  country text not null check (country ~ '^[A-Z]{2}$'),
  city text check (city is null or char_length(city) <= 80),
  description text not null check (char_length(description) between 20 and 1000),
  programs text check (programs is null or char_length(programs) <= 1000),
  contact_name text not null check (char_length(contact_name) between 2 and 120),
  contact_role text check (contact_role is null or char_length(contact_role) <= 120),
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 254),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 40),
  locale text not null default 'ar' check (locale in ('ar','en')),
  applicant_id uuid references public.profiles(id) on delete set null,
  status public.org_application_status not null default 'pending',
  decision_note text check (decision_note is null or char_length(decision_note) <= 2000),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  organization_id uuid references public.organizations(id) on delete set null,
  created_at timestamptz not null default now()
);
-- One open application per contact email; a second submission gets a friendly "already received".
create unique index organization_applications_one_pending on public.organization_applications (lower(contact_email)) where status = 'pending';
create index on public.organization_applications (status, created_at desc);

create table public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.org_member_role not null default 'member',
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles(id) on delete set null,
  revoked_at timestamptz
);
create unique index organization_invites_one_open on public.organization_invites (organization_id, email)
  where accepted_at is null and revoked_at is null;
create index on public.organization_invites (email);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.is_org_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_org is not null and exists (
    select 1 from public.organization_members where organization_id = p_org and user_id = auth.uid() and role = 'admin');
$$;
grant execute on function private.is_org_admin(uuid) to anon, authenticated, service_role;

create or replace function private.token_hash(p_token text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
$$;

create or replace function private.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(email) from public.profiles where id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.organization_applications enable row level security;
alter table public.organization_invites enable row level security;

create policy org_applications_select on public.organization_applications for select
  using ((select private.is_operator()) or (select private.is_worker()));
create policy org_applications_write on public.organization_applications for all
  using ((select private.is_operator()) or (select private.is_worker()))
  with check ((select private.is_operator()) or (select private.is_worker()));

-- Invitations: the organization's admins and the platform team see them. Writes go through the
-- functions below (and the worker), never straight from the browser.
create policy org_invites_select on public.organization_invites for select
  using (private.is_org_admin(organization_id) or (select private.is_operator()) or (select private.is_worker()));
create policy org_invites_write on public.organization_invites for all
  using ((select private.is_worker())) with check ((select private.is_worker()));

-- Members now see their whole team (not only their own row).
drop policy org_members_select on public.organization_members;
create policy org_members_select on public.organization_members for select
  using (user_id = (select auth.uid()) or private.is_org_member(organization_id)
         or (select private.is_operator()) or (select private.is_worker()));

-- The platform team is told about every new application (in-app; the server also emails them).
create or replace function private.notify_org_application() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
  select p.id, 'org_application',
         'طلب انضمام جديد: ' || new.org_name, new.contact_name || ' قدّم طلب انضمام كجهة منظمة.',
         'New accelerator application: ' || new.org_name, new.contact_name || ' applied to join as an organization.',
         '/admin/organizations'
    from public.profiles p where p.role = 'operator' and not p.is_seed;
  return new;
end $$;
create trigger organization_applications_notify after insert on public.organization_applications
  for each row execute function private.notify_org_application();

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Create (or renew) an invitation. The caller passes only the hash of the token it will email.
create or replace function public.create_org_invite(p_org uuid, p_email text, p_role public.org_member_role, p_token_hash text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_id uuid;
begin
  if not (private.is_org_admin(p_org) or private.is_operator() or private.is_worker()) then raise exception 'forbidden'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid email'; end if;
  if exists (select 1 from public.organization_members m join public.profiles p on p.id = m.user_id
              where m.organization_id = p_org and lower(p.email) = v_email) then
    raise exception 'already a member';
  end if;
  update public.organization_invites
     set token_hash = p_token_hash, role = coalesce(p_role, role), invited_by = auth.uid(),
         created_at = now(), expires_at = now() + interval '14 days'
   where organization_id = p_org and email = v_email and accepted_at is null and revoked_at is null
  returning id into v_id;
  if v_id is null then
    insert into public.organization_invites (organization_id, email, role, token_hash, invited_by)
    values (p_org, v_email, coalesce(p_role, 'member'), p_token_hash, auth.uid())
    returning id into v_id;
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'invite', 'organization', p_org, jsonb_build_object('email', v_email, 'role', coalesce(p_role, 'member')));
  return v_id;
end $$;

create or replace function public.revoke_org_invite(p_invite uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare i public.organization_invites;
begin
  select * into i from public.organization_invites where id = p_invite;
  if i.id is null or not (private.is_org_admin(i.organization_id) or private.is_operator()) then raise exception 'forbidden'; end if;
  update public.organization_invites set revoked_at = now() where id = p_invite and accepted_at is null;
end $$;

-- What the invite page shows for a token. Anyone holding the link may see it (the link is the secret).
create or replace function public.org_invite_preview(p_token text)
returns table (organization_id uuid, organization_name text, email text, role public.org_member_role,
               state text, has_account boolean, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.organization_id, o.name, i.email, i.role,
         case when i.revoked_at is not null then 'revoked'
              when i.accepted_at is not null then 'accepted'
              when i.expires_at < now() then 'expired'
              else 'valid' end,
         exists (select 1 from public.profiles p where lower(p.email) = i.email),
         i.expires_at
    from public.organization_invites i join public.organizations o on o.id = i.organization_id
   where i.token_hash = private.token_hash(p_token);
$$;

-- Join through an invitation. Only the account the invitation was sent to can use it.
create or replace function public.accept_org_invite(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.organization_invites;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into i from public.organization_invites where token_hash = private.token_hash(p_token) for update;
  if i.id is null or i.revoked_at is not null then raise exception 'invalid invite'; end if;
  if i.accepted_at is not null then
    if i.accepted_by = auth.uid() then return i.organization_id; end if;
    raise exception 'invite already used';
  end if;
  if i.expires_at < now() then raise exception 'invite expired'; end if;
  if private.my_email() is distinct from i.email then raise exception 'invite is for another email'; end if;

  insert into public.organization_members (organization_id, user_id, added_by, role)
  values (i.organization_id, auth.uid(), i.invited_by, i.role)
  on conflict (organization_id, user_id) do update
    set role = case when excluded.role = 'admin' then 'admin'::public.org_member_role else public.organization_members.role end;
  update public.organization_invites set accepted_at = now(), accepted_by = auth.uid() where id = i.id;
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'join', 'organization', i.organization_id, jsonb_build_object('invite_id', i.id, 'role', i.role));
  return i.organization_id;
end $$;

-- New account created on the invite page: the invitation link proves the person reads that inbox,
-- so the account is confirmed right away instead of sending a second confirmation email round trip.
-- Worker only (called by the server right after sign-up), and only for an account made minutes ago.
create or replace function public.worker_confirm_invited_signup(p_token text, p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare i public.organization_invites;
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  select * into i from public.organization_invites where token_hash = private.token_hash(p_token);
  if i.id is null or i.revoked_at is not null or i.accepted_at is not null or i.expires_at < now() then return false; end if;
  update auth.users set email_confirmed_at = now()
   where id = p_user and lower(email) = i.email and email_confirmed_at is null
     and created_at > now() - interval '15 minutes';
  return found;
end $$;

-- The team page: members with their emails (visible to teammates) and, for admins, open invitations.
create or replace function public.org_team(p_org uuid)
returns table (user_id uuid, email text, role public.org_member_role, joined_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_org_member(p_org) or private.is_operator()) then raise exception 'forbidden'; end if;
  return query
  select m.user_id, p.email, m.role, m.created_at
    from public.organization_members m join public.profiles p on p.id = m.user_id
   where m.organization_id = p_org
   order by m.role, m.created_at;
end $$;

-- Admins remove teammates (or anyone leaves). The last admin cannot leave the organization empty-handed.
create or replace function public.remove_org_member(p_org uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (private.is_org_admin(p_org) or private.is_operator() or p_user = auth.uid()) then raise exception 'forbidden'; end if;
  if not private.is_operator()
     and exists (select 1 from public.organization_members where organization_id = p_org and user_id = p_user and role = 'admin')
     and (select count(*) from public.organization_members where organization_id = p_org and role = 'admin') <= 1 then
    raise exception 'last admin';
  end if;
  delete from public.organization_members where organization_id = p_org and user_id = p_user;
end $$;

create or replace function public.set_org_member_role(p_org uuid, p_user uuid, p_role public.org_member_role)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (private.is_org_admin(p_org) or private.is_operator()) then raise exception 'forbidden'; end if;
  if p_role = 'member' and not private.is_operator()
     and (select count(*) from public.organization_members where organization_id = p_org and role = 'admin' and user_id <> p_user) = 0 then
    raise exception 'last admin';
  end if;
  update public.organization_members set role = p_role where organization_id = p_org and user_id = p_user;
end $$;

-- Approve an application: create the organization and invite its contact as admin.
-- When the person who applied is signed in with the contact email, they join at once.
create or replace function public.approve_organization_application(p_application uuid, p_token_hash text, p_can_publish boolean default false)
returns table (organization_id uuid, joined boolean)
language plpgsql security definer set search_path = '' as $$
declare
  a public.organization_applications;
  v_org uuid;
  v_joined boolean := false;
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  select * into a from public.organization_applications where id = p_application for update;
  if a.id is null then raise exception 'not found'; end if;
  if a.status <> 'pending' then raise exception 'already decided'; end if;

  insert into public.organizations (name, website, can_publish, kind, country, description)
  values (a.org_name, a.website, coalesce(p_can_publish, false), a.kind, a.country, a.description)
  returning id into v_org;

  insert into public.organization_invites (organization_id, email, role, token_hash, invited_by)
  values (v_org, lower(a.contact_email), 'admin', p_token_hash, auth.uid());

  if a.applicant_id is not null and exists (
       select 1 from public.profiles p where p.id = a.applicant_id and lower(p.email) = lower(a.contact_email)) then
    insert into public.organization_members (organization_id, user_id, added_by, role)
    values (v_org, a.applicant_id, auth.uid(), 'admin');
    update public.organization_invites set accepted_at = now(), accepted_by = a.applicant_id
     where organization_invites.organization_id = v_org and token_hash = p_token_hash;
    v_joined := true;
  end if;

  update public.organization_applications
     set status = 'approved', organization_id = v_org, reviewed_by = auth.uid(), reviewed_at = now()
   where id = a.id;
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'approve', 'organization_application', a.id, jsonb_build_object('organization_id', v_org));
  return query select v_org, v_joined;
end $$;

create or replace function public.reject_organization_application(p_application uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  update public.organization_applications
     set status = 'rejected', decision_note = nullif(btrim(left(p_note, 2000)), ''), reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_application and status = 'pending';
  if not found then raise exception 'already decided'; end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'reject', 'organization_application', p_application, null);
end $$;

revoke execute on function public.create_org_invite(uuid, text, public.org_member_role, text), public.revoke_org_invite(uuid),
  public.accept_org_invite(text), public.org_team(uuid), public.remove_org_member(uuid, uuid),
  public.set_org_member_role(uuid, uuid, public.org_member_role),
  public.approve_organization_application(uuid, text, boolean), public.reject_organization_application(uuid, text),
  public.worker_confirm_invited_signup(text, uuid) from public, anon;
grant execute on function public.create_org_invite(uuid, text, public.org_member_role, text), public.revoke_org_invite(uuid),
  public.accept_org_invite(text), public.org_team(uuid), public.remove_org_member(uuid, uuid),
  public.set_org_member_role(uuid, uuid, public.org_member_role),
  public.approve_organization_application(uuid, text, boolean), public.reject_organization_application(uuid, text)
  to authenticated;
-- The worker authenticates as anon plus a secret header (see private.is_worker), so the worker-only
-- function must stay callable by anon; it refuses everyone else inside.
grant execute on function public.worker_confirm_invited_signup(text, uuid) to anon, authenticated, service_role;
revoke execute on function public.org_invite_preview(text) from public;
grant execute on function public.org_invite_preview(text) to anon, authenticated, service_role;
