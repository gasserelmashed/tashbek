-- Company matches show the other company to both sides, whether or not it is listed publicly:
-- both founders opted in to company introductions (consent_company_matches). Only the fields
-- needed to decide whether to reach out are returned; the email only when allow_contact is on.
create or replace function public.my_company_matches()
returns table (
  match_id uuid, ai_score int, suggestion_ar text, first_step_ar text, reason_en text, state public.match_state,
  feedback text, sent_at timestamptz, other_name text, other_slug text, other_logo text, other_one_liner text,
  other_country text, other_stage public.company_stage, other_sectors text[], other_is_public boolean,
  other_founder text, other_email text
)
language sql stable security definer set search_path = '' as $$
  select m.id, m.ai_score, m.ai_suggestion_ar, m.ai_first_step_ar, m.ai_reason_en, m.state, m.feedback, m.sent_at,
         o.company_name, o.slug, o.logo_url, o.one_liner, o.country, o.stage, o.sectors, o.is_public,
         o.founder_name, case when o.allow_contact then o.contact_email end
    from public.matches m
    join public.companies o on o.id = case when m.company_id = private.my_company_id() then m.other_company_id else m.company_id end
   where m.kind = 'company' and m.passed_gate and m.state <> 'suppressed' and m.sent_at is not null
     and private.my_company_id() in (m.company_id, m.other_company_id)
   order by m.sent_at desc;
$$;

revoke execute on function public.my_company_matches() from public, anon;
grant execute on function public.my_company_matches() to authenticated;
