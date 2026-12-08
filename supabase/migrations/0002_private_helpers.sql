-- Move policy helpers out of the exposed API schema (Supabase advisor 0028/0029),
-- and pg_trgm out of public (advisor 0014). Policies reference functions by OID,
-- so they keep working after the move.

create schema if not exists private;
grant usage on schema private to anon, authenticated;

alter function public.current_profile_id() set schema private;
alter function public.is_member(uuid) set schema private;

create or replace function private.is_member(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.org_id = org and m.profile_id = private.current_profile_id())
$$;

grant execute on function private.current_profile_id() to anon, authenticated;
grant execute on function private.is_member(uuid) to anon, authenticated;

alter extension pg_trgm set schema extensions;

-- Re-point the write paths at the moved helper.
create or replace function public.create_startup(p_name text, p_slug text, p_tagline text, p_country text, p_city text, p_sector text, p_stage public.stage)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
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

create or replace function public.request_intro(p_opportunity text, p_message text, p_answers jsonb, p_nda boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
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

create or replace function public.respond_intro(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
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

-- Close unanswered intro requests every hour so credits return reliably. [PRD]
create extension if not exists pg_cron;
select cron.schedule('expire-intro-requests', '7 * * * *', $$select public.expire_intro_requests()$$);
