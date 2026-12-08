-- Write paths used by the web app.

-- Publishes an opportunity for a startup the caller belongs to. The server sets
-- dates and counters; the published_requires_terms CHECK still guards the terms.
create or replace function public.publish_opportunity(
  p_org uuid, p_type public.opportunity_type, p_title text, p_archetype text, p_summary text,
  p_skills text[], p_remote_ok boolean, p_terms jsonb, p_questions jsonb, p_gated_detail text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  oid text;
begin
  if not private.is_member(p_org) then raise exception 'not a member of this organization'; end if;
  if char_length(coalesce(p_title, '')) < 8 or char_length(coalesce(p_summary, '')) < 40 then
    raise exception 'title or summary too short';
  end if;
  insert into public.opportunities (org_id, type, status, title, archetype, summary, skills, remote_ok, terms, questions, published_at, expires_at)
  values (p_org, p_type, 'published', p_title, p_archetype, p_summary, coalesce(p_skills, '{}'), p_remote_ok, p_terms,
          coalesce(p_questions, '[]'), now(), now() + interval '30 days')
  returning id into oid;
  if nullif(trim(p_gated_detail), '') is not null then
    insert into public.opportunity_private (opportunity_id, gated_detail) values (oid, p_gated_detail);
  end if;
  return oid;
end $$;

-- Records that an accepted requester opened the gated detail (founders see this log). [PRD]
create or replace function public.log_disclosure(p_opportunity text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
begin
  if me is null then return; end if;
  if exists (select 1 from public.intro_requests r
             where r.opportunity_id = p_opportunity and r.from_profile = me and r.status = 'accepted')
     and not exists (select 1 from public.disclosure_access_log l
                     where l.opportunity_id = p_opportunity and l.viewer_id = me and l.viewed_at > now() - interval '1 day') then
    insert into public.disclosure_access_log (opportunity_id, viewer_id) values (p_opportunity, me);
  end if;
end $$;

revoke execute on function public.publish_opportunity(uuid, public.opportunity_type, text, text, text, text[], boolean, jsonb, jsonb, text) from public, anon;
revoke execute on function public.log_disclosure(text) from public, anon;
grant execute on function public.publish_opportunity(uuid, public.opportunity_type, text, text, text, text[], boolean, jsonb, jsonb, text) to authenticated;
grant execute on function public.log_disclosure(text) to authenticated;

-- Opportunities are published only through publish_opportunity().
drop policy "members insert opportunities" on public.opportunities;
