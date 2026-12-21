-- Weekly Tashbek (التشبيك الأسبوعي): every week, each person who turned it on gets one or two
-- introductions to people they should meet, across every kind of account: startups, investors,
-- accelerators and talent who work for a share.
--
-- * Double opt-in. Each side says yes or "not now" privately. Only when both say yes does a
--   private conversation open (no message-request limits: both asked for it).
-- * A "not now" is never shown. The other side keeps seeing "waiting" until the week ends, then
--   "this intro closed", exactly as if nobody answered. The team sees totals, never who declined.
-- * Opt-in only. Nobody is shown to anyone until they turn Weekly Tashbek on and pick who they want
--   to meet (startups, investors, accelerators, talent). Both sides must want to meet the other kind.
-- * Why you two: each side gets reasons written for them, stored as codes the app renders in
--   Arabic or English (sector, stage, raising now, open role, open program, co-founder fit...).
--   Reasons use only what the person already shows publicly or chose to share by opting in:
--   never revenue, funding raised, ticket sizes or contact details.
-- * Rounds: Sunday 08:00 Cairo (the working week starts Sunday in Egypt and most of the Gulf).
--   Someone who turns it on mid-week gets a first round right away. A pair is never introduced
--   twice, and two people where one declined the other's message request are never paired.
-- * Fair: two passes, so everyone gets one intro before anyone gets a second.
-- * Market-aware: pairs need the same country, unless an investor invests there or the talent
--   works remotely, so Egypt and each Gulf country fill up on their own as people join.
-- * The team: weekly totals, a "run now" button, and hand-made ("concierge") intros with a note.
-- Additive: no existing row or policy changes.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.intro_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  enabled boolean not null default true,
  -- The identity they are introduced as.
  identity_kind text not null check (identity_kind in ('company','organization','investor','talent')),
  company_id uuid references public.companies(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  -- Who they want to meet.
  looking_for text[] not null check (cardinality(looking_for) between 1 and 4
    and looking_for <@ array['startups','investors','accelerators','talent']),
  -- "This week I'm looking for...": shown on their intro cards.
  weekly_ask text check (weekly_ask is null or char_length(weekly_ask) between 1 and 160),
  per_week int not null default 2 check (per_week between 1 and 3),
  email_me boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint intro_identity check (
    (identity_kind = 'company' and company_id is not null and organization_id is null)
    or (identity_kind = 'organization' and organization_id is not null and company_id is null)
    or (identity_kind in ('investor','talent') and company_id is null and organization_id is null))
);

comment on table public.intro_settings is
  'Weekly Tashbek opt-in. Private: the person and the team. Written through save_intro_settings().';

create table public.intros (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  -- user_a < user_b as text, same key as conversations.pair_key.
  pair_key text not null,
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  a_kind text not null check (a_kind in ('company','organization','investor','talent')),
  a_company uuid references public.companies(id) on delete cascade,
  a_org uuid references public.organizations(id) on delete cascade,
  b_kind text not null check (b_kind in ('company','organization','investor','talent')),
  b_company uuid references public.companies(id) on delete cascade,
  b_org uuid references public.organizations(id) on delete cascade,
  score int not null default 0,
  reasons_for_a jsonb not null default '[]',
  reasons_for_b jsonb not null default '[]',
  source text not null default 'auto' check (source in ('auto','team')),
  team_note text check (team_note is null or char_length(team_note) <= 500),
  a_answer text check (a_answer in ('yes','no')),
  a_answered_at timestamptz,
  b_answer text check (b_answer in ('yes','no')),
  b_answered_at timestamptz,
  matched_at timestamptz,
  conversation_id uuid references public.conversations(id) on delete set null,
  a_feedback text check (a_feedback in ('met','useful','not_useful')),
  b_feedback text check (b_feedback in ('met','useful','not_useful')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint intro_pair_order check (user_a::text < user_b::text and pair_key = user_a::text || ':' || user_b::text),
  constraint intro_once_a_week unique (week_start, pair_key)
);
create index on public.intros (pair_key);
create index on public.intros (user_a, week_start desc);
create index on public.intros (user_b, week_start desc);
create index on public.intros (week_start);

comment on table public.intros is
  'Weekly Tashbek introductions. No direct access: each person reads their side through my_intros(); the other side''s answer is never returned unless both said yes.';

alter table public.intro_settings enable row level security;
alter table public.intros enable row level security;

create policy intro_settings_select on public.intro_settings for select
  using (user_id = (select auth.uid()) or (select private.is_operator()) or (select private.is_worker()));

revoke all on public.intro_settings from anon, authenticated;
grant select on public.intro_settings to authenticated;
revoke all on public.intros from anon, authenticated;
grant all on public.intro_settings, public.intros to service_role;

-- ---------------------------------------------------------------------------
-- Who can be introduced, and how well two people fit
-- ---------------------------------------------------------------------------

-- The Cairo week (starting Sunday) that contains a moment.
create or replace function private.intro_week(p_at timestamptz default now()) returns date
language sql stable set search_path = '' as $$
  select ((p_at at time zone 'Africa/Cairo')::date - extract(dow from (p_at at time zone 'Africa/Cairo'))::int);
$$;

-- When a week's intros close: the next Sunday 08:00 Cairo.
create or replace function private.intro_week_end(p_week date) returns timestamptz
language sql stable set search_path = '' as $$
  select ((p_week + 7)::timestamp + time '08:00') at time zone 'Africa/Cairo';
$$;

create type private.intro_person as (
  user_id uuid,
  kind text,
  company_id uuid,
  organization_id uuid,
  country text,
  sectors text[],
  stage text,
  needs text[],
  raising boolean,
  role text,
  comp text[],
  remote boolean,
  geos text[],
  rounds text[],
  role_cats text[],
  looking_for text[],
  per_week int
);

-- Everyone who turned Weekly Tashbek on and whose identity others may still see.
create or replace function private.intro_people() returns setof private.intro_person
language sql stable security definer set search_path = '' as $$
  select s.user_id, s.identity_kind, s.company_id, s.organization_id,
         coalesce(c.country, o.country, i.country, t.country),
         coalesce(c.sectors, i.sectors, t.sectors, '{}'::text[]),
         c.stage::text,
         coalesce(c.needs, '{}'::text[]),
         coalesce(c.currently_raising, false),
         t.primary_role,
         coalesce(t.compensation_types, '{}'::text[]),
         coalesce('remote' = any(t.work_modes), false),
         coalesce(i.geographies, '{}'::text[]),
         coalesce(i.rounds, '{}'::text[]),
         coalesce((select array_agg(distinct r.category) from public.equity_roles r
                    where r.company_id = c.id and r.status = 'open' and r.hidden_at is null), '{}'::text[]),
         s.looking_for, s.per_week
    from public.intro_settings s
    join public.profiles p on p.id = s.user_id and not p.is_seed
    left join public.companies c on s.identity_kind = 'company' and c.id = s.company_id
         and c.owner_id = s.user_id and c.status = 'active' and c.is_public
    left join public.organizations o on s.identity_kind = 'organization' and o.id = s.organization_id
         and exists (select 1 from public.organization_members m where m.organization_id = o.id and m.user_id = s.user_id)
    left join public.investor_profiles i on s.identity_kind = 'investor' and i.user_id = s.user_id and i.status = 'approved'
    left join public.talent_profiles t on s.identity_kind = 'talent' and t.user_id = s.user_id
         and t.hidden_at is null and t.is_open
   where s.enabled
     and case s.identity_kind when 'company' then c.id is not null when 'organization' then o.id is not null
                              when 'investor' then i.user_id is not null else t.user_id is not null end;
$$;

create or replace function private.intro_rank(p_kind text) returns int
language sql immutable set search_path = '' as $$
  select case p_kind when 'company' then 1 when 'organization' then 2 when 'investor' then 3 else 4 end;
$$;

create or replace function private.intro_category(p_kind text) returns text
language sql immutable set search_path = '' as $$
  select case p_kind when 'company' then 'startups' when 'organization' then 'accelerators'
                     when 'investor' then 'investors' else 'talent' end;
$$;

-- The rounds an investor writes that suit a startup's stage.
create or replace function private.stage_rounds(p_stage text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_stage
    when 'idea' then array['pre_seed'] when 'prototype' then array['pre_seed','seed']
    when 'pre_revenue' then array['pre_seed','seed'] when 'early_revenue' then array['seed','bridge','series_a']
    when 'growth' then array['series_a','series_b_plus'] else '{}'::text[] end;
$$;

-- How well two people fit, and why, written for each side. Score 0 means "don't introduce".
-- for_a: reasons shown to a (about b). for_b: reasons shown to b (about a). Each reason is
-- {"k": code, ...} and the app turns it into a sentence.
create or replace function private.intro_score(a private.intro_person, b private.intro_person,
  out score int, out for_a jsonb, out for_b jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  x private.intro_person; y private.intro_person; swapped boolean := false;
  rx jsonb := '[]'; ry jsonb := '[]';  -- rx: shown to x about y; ry: shown to y about x
  common text[]; same_country boolean; tech text[] := array['engineering','product','design','data'];
  fit boolean := false; prog record; tmp jsonb;
begin
  score := 0; for_a := '[]'; for_b := '[]';
  if a.user_id = b.user_id then return; end if;
  -- Both must want to meet the other's kind.
  if not (private.intro_category(b.kind) = any(a.looking_for) and private.intro_category(a.kind) = any(b.looking_for)) then
    return;
  end if;
  if private.intro_rank(a.kind) > private.intro_rank(b.kind) then x := b; y := a; swapped := true; else x := a; y := b; end if;
  same_country := x.country is not null and x.country = y.country;
  common := array(select unnest(x.sectors) intersect select unnest(y.sectors) order by 1);

  if x.kind = 'company' and y.kind = 'investor' then
    if not (x.raising or 'funding' = any(x.needs)) then return; end if;
    if cardinality(y.sectors) > 0 and not (x.sectors && y.sectors) then return; end if;
    if cardinality(y.geos) > 0 and not (x.country = any(y.geos)) then return; end if;
    if cardinality(y.geos) = 0 and not same_country then return; end if;
    score := 50;
    ry := ry || jsonb_build_object('k', case when x.raising then 'raising' else 'seeks_funding' end);
    if x.raising then score := score + 15; end if;
    if cardinality(common) > 0 then
      score := score + 15;
      rx := rx || jsonb_build_object('k', 'invests_sector', 's', to_jsonb(common));
      ry := ry || jsonb_build_object('k', 'in_your_sector', 's', to_jsonb(common));
    else
      rx := rx || jsonb_build_object('k', 'invests_open');
    end if;
    if cardinality(y.rounds) > 0 and y.rounds && private.stage_rounds(x.stage) then
      score := score + 10;
      rx := rx || jsonb_build_object('k', 'invests_stage', 'v', x.stage);
    end if;
    ry := ry || jsonb_build_object('k', 'stage', 'v', x.stage);
    if x.country = any(y.geos) then
      score := score + 10; rx := rx || jsonb_build_object('k', 'invests_country');
    elsif same_country then
      score := score + 10; rx := rx || jsonb_build_object('k', 'same_country'); ry := ry || jsonb_build_object('k', 'same_country');
    end if;

  elsif x.kind = 'company' and y.kind = 'talent' then
    if not (same_country or y.remote) then return; end if;
    score := 40;
    if y.role = any(x.role_cats) then
      fit := true; score := score + 25;
      rx := rx || jsonb_build_object('k', 'fills_role', 'v', y.role);
      ry := ry || jsonb_build_object('k', 'open_role', 'v', y.role);
    elsif (y.role = any(tech) and 'technical_talent' = any(x.needs))
       or (y.role <> all(tech) and y.role <> 'other' and 'commercial_talent' = any(x.needs)) then
      fit := true; score := score + 15;
      rx := rx || jsonb_build_object('k', 'fills_need', 'v', y.role);
      ry := ry || jsonb_build_object('k', 'needs_role', 'v', y.role);
    end if;
    if 'cofounder' = any(y.comp) and 'co_founder' = any(x.needs) then
      fit := true; score := score + 15;
      rx := rx || jsonb_build_object('k', 'open_to_cofound');
      ry := ry || jsonb_build_object('k', 'seeks_cofounder');
    end if;
    if not fit then return; end if;
    if y.comp && array['equity','revenue_share','cofounder','equity_plus_salary'] then
      rx := rx || jsonb_build_object('k', 'works_for_share');
    end if;
    if cardinality(common) > 0 then
      score := score + 10;
      rx := rx || jsonb_build_object('k', 'knows_sector', 's', to_jsonb(common));
      ry := ry || jsonb_build_object('k', 'in_your_sector', 's', to_jsonb(common));
    end if;
    if same_country then
      score := score + 10; rx := rx || jsonb_build_object('k', 'same_country'); ry := ry || jsonb_build_object('k', 'same_country');
    else
      rx := rx || jsonb_build_object('k', 'works_remote');
    end if;

  elsif x.kind = 'company' and y.kind = 'organization' then
    select o.slug, o.title_ar, o.title_en, o.deadline into prog
      from public.opportunities o
     where o.organization_id = y.organization_id and o.status = 'published'
       and o.deadline >= (now() at time zone 'Africa/Cairo')::date
       and (o.eligible_sectors is null or o.eligible_sectors && x.sectors)
       and (o.eligible_countries is null or x.country = any(o.eligible_countries))
       and (o.eligible_stages is null or x.stage = any(o.eligible_stages))
     order by o.deadline limit 1;
    if prog.slug is not null then
      score := 60;
      tmp := jsonb_build_object('slug', prog.slug, 'ar', prog.title_ar, 'en', coalesce(prog.title_en, prog.title_ar), 'deadline', prog.deadline);
      rx := rx || (jsonb_build_object('k', 'open_program') || tmp);
      ry := ry || (jsonb_build_object('k', 'fits_program') || tmp);
    elsif same_country and x.needs && array['mentorship','funding','visibility','market_entry','customers'] then
      score := 35;
      rx := rx || jsonb_build_object('k', 'supports_startups');
    else
      return;
    end if;
    ry := ry || jsonb_build_object('k', 'stage', 'v', x.stage);
    if cardinality(x.needs) > 0 then
      ry := ry || jsonb_build_object('k', 'needs', 'v', to_jsonb(x.needs[1:2]));
    end if;
    if cardinality(x.sectors) > 0 then ry := ry || jsonb_build_object('k', 'works_in', 's', to_jsonb(x.sectors[1:2])); end if;
    if same_country then
      score := score + 10; rx := rx || jsonb_build_object('k', 'same_country'); ry := ry || jsonb_build_object('k', 'same_country');
    end if;

  elsif x.kind = 'company' and y.kind = 'company' then
    -- Founders in the same space and country: swap notes, share suppliers, maybe partner.
    if cardinality(common) = 0 or not same_country then return; end if;
    score := 30;
    rx := rx || jsonb_build_object('k', 'peer_sector', 's', to_jsonb(common));
    ry := ry || jsonb_build_object('k', 'peer_sector', 's', to_jsonb(common));
    if x.stage = y.stage then
      score := score + 10;
      rx := rx || jsonb_build_object('k', 'same_stage', 'v', x.stage);
      ry := ry || jsonb_build_object('k', 'same_stage', 'v', x.stage);
    end if;
    tmp := to_jsonb(array(select unnest(x.needs) intersect select unnest(y.needs) order by 1));
    if jsonb_array_length(tmp) > 0 then
      score := score + 10;
      rx := rx || jsonb_build_object('k', 'shared_need', 'v', tmp);
      ry := ry || jsonb_build_object('k', 'shared_need', 'v', tmp);
    end if;

  elsif x.kind = 'organization' and y.kind = 'investor' then
    if not exists (select 1 from public.opportunities o where o.organization_id = x.organization_id and o.status = 'published'
                    and o.deadline >= (now() at time zone 'Africa/Cairo')::date) then return; end if;
    if not (same_country or x.country = any(y.geos)) then return; end if;
    score := 35;
    rx := rx || jsonb_build_object('k', 'investor_for_cohort');
    ry := ry || jsonb_build_object('k', 'org_deal_flow');
    if same_country then score := score + 10; rx := rx || jsonb_build_object('k', 'same_country'); ry := ry || jsonb_build_object('k', 'same_country'); end if;

  elsif x.kind = 'investor' and y.kind = 'investor' then
    if cardinality(common) = 0 then return; end if;
    score := 30;
    rx := rx || jsonb_build_object('k', 'coinvest', 's', to_jsonb(common));
    ry := ry || jsonb_build_object('k', 'coinvest', 's', to_jsonb(common));
    if same_country then score := score + 10; rx := rx || jsonb_build_object('k', 'same_country'); ry := ry || jsonb_build_object('k', 'same_country'); end if;

  elsif x.kind = 'talent' and y.kind = 'talent' then
    -- Two people open to co-founding, one technical and one not: a founding team.
    if not ('cofounder' = any(x.comp) and 'cofounder' = any(y.comp)) then return; end if;
    if (x.role = any(tech)) = (y.role = any(tech)) then return; end if;
    if not (same_country or (x.remote and y.remote)) then return; end if;
    score := 40;
    rx := rx || jsonb_build_object('k', 'cofounder_pair', 'v', y.role);
    ry := ry || jsonb_build_object('k', 'cofounder_pair', 'v', x.role);
    if cardinality(common) > 0 then
      score := score + 10;
      rx := rx || jsonb_build_object('k', 'in_your_sector', 's', to_jsonb(common));
      ry := ry || jsonb_build_object('k', 'in_your_sector', 's', to_jsonb(common));
    end if;
    if same_country then score := score + 10; rx := rx || jsonb_build_object('k', 'same_country'); ry := ry || jsonb_build_object('k', 'same_country'); end if;

  else
    return;
  end if;

  score := least(score, 100);
  if swapped then for_a := ry; for_b := rx; else for_a := rx; for_b := ry; end if;
end $$;

-- ---------------------------------------------------------------------------
-- The weekly round
-- ---------------------------------------------------------------------------

-- Make this week's intros. With p_only, only pairs that include that person (their first round
-- when they turn Weekly Tashbek on). Returns how many intros were made.
create or replace function private.run_intro_round(p_week date default null, p_only uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_week date := coalesce(p_week, private.intro_week());
  v_expires timestamptz := greatest(private.intro_week_end(coalesce(p_week, private.intro_week())), now() + interval '3 days');
  v_made int := 0; v_pass int; r record; ca int; cb int; ua int; ub int;
begin
  if to_regclass('pg_temp.intro_ppl') is not null then drop table pg_temp.intro_ppl; end if;
  if to_regclass('pg_temp.intro_cand') is not null then drop table pg_temp.intro_cand; end if;
  if to_regclass('pg_temp.intro_used') is not null then drop table pg_temp.intro_used; end if;
  if to_regclass('pg_temp.intro_made') is not null then drop table pg_temp.intro_made; end if;
  create temp table intro_ppl of private.intro_person;
  insert into intro_ppl select * from private.intro_people();
  create temp table intro_used (user_id uuid primary key, cap int not null, used int not null);
  create temp table intro_made (made_a uuid not null, made_b uuid not null);
  insert into intro_used
  select p.user_id, p.per_week,
         (select count(*)::int from public.intros i where i.week_start = v_week and (i.user_a = p.user_id or i.user_b = p.user_id))
    from intro_ppl p;

  create temp table intro_cand as
  select least(x.user_id::text, y.user_id::text) || ':' || greatest(x.user_id::text, y.user_id::text) as pair_key,
         x.user_id as ua, y.user_id as ub, x.kind as ka, x.company_id as ca_, x.organization_id as oa,
         y.kind as kb, y.company_id as cb_, y.organization_id as ob, s.score, s.for_a, s.for_b
    from intro_ppl x
    join intro_ppl y on x.user_id::text < y.user_id::text
     -- Cheap blocking before scoring: same country, or a side that can cross borders.
     and (x.country = y.country or x.kind = 'investor' or y.kind = 'investor' or x.remote or y.remote)
   cross join lateral private.intro_score(x, y) s
   where s.score >= 30
     and (p_only is null or x.user_id = p_only or y.user_id = p_only);

  -- Never twice, and never two people where one declined the other's message request.
  delete from intro_cand c where exists (select 1 from public.intros i where i.pair_key = c.pair_key);
  delete from intro_cand c where exists (
    select 1 from public.conversations cv join public.conversation_members m on m.conversation_id = cv.id
     where cv.pair_key = c.pair_key and m.declined_at is not null);

  for v_pass in 1..2 loop
    for r in select * from intro_cand order by score desc, md5(pair_key || v_week::text) loop
      select cap, used into ca, ua from intro_used where user_id = r.ua;
      select cap, used into cb, ub from intro_used where user_id = r.ub;
      if ua >= (case v_pass when 1 then 1 else ca end) or ub >= (case v_pass when 1 then 1 else cb end) then continue; end if;
      insert into public.intros (week_start, pair_key, user_a, user_b, a_kind, a_company, a_org, b_kind, b_company, b_org,
                                 score, reasons_for_a, reasons_for_b, source, expires_at)
      values (v_week, r.pair_key, r.ua, r.ub, r.ka, r.ca_, r.oa, r.kb, r.cb_, r.ob, r.score, r.for_a, r.for_b, 'auto', v_expires)
      on conflict do nothing;
      if found then
        v_made := v_made + 1;
        insert into intro_made values (r.ua, r.ub);
        update intro_used set used = used + 1 where user_id in (r.ua, r.ub);
        delete from intro_cand where pair_key = r.pair_key;
      end if;
    end loop;
  end loop;

  -- One notification per person who got something new in this run.
  insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
  select u.uid, 'intro_new',
         'تشبيك الأسبوع: ' || case when count(*) = 1 then 'تعارف جديد' else count(*) || ' تعارفات جديدة' end,
         'شوف مين ممكن تقابل الأسبوع ده وليه. ردّك بيفضل بينك وبين تشبيك.',
         'Weekly Tashbek: ' || case when count(*) = 1 then 'a new intro' else count(*) || ' new intros' end,
         'See who you could meet this week and why. Your answer stays between you and Tashbek.',
         '/intros'
    from (select unnest(array[made_a, made_b]) as uid from intro_made) u
   group by u.uid;

  if v_made > 0 and p_only is null then
    perform private.enqueue('intro_emails', jsonb_build_object('week', v_week));
  end if;

  if to_regclass('pg_temp.intro_ppl') is not null then drop table pg_temp.intro_ppl; end if;
  if to_regclass('pg_temp.intro_cand') is not null then drop table pg_temp.intro_cand; end if;
  if to_regclass('pg_temp.intro_used') is not null then drop table pg_temp.intro_used; end if;
  if to_regclass('pg_temp.intro_made') is not null then drop table pg_temp.intro_made; end if;
  return v_made;
end $$;

-- ---------------------------------------------------------------------------
-- The person's side
-- ---------------------------------------------------------------------------

-- Turn Weekly Tashbek on or off, and say who you want to meet. Turning it on for the first time
-- this week runs a first round for you right away.
create or replace function public.save_intro_settings(p_enabled boolean, p_kind text, p_company uuid, p_org uuid,
  p_looking_for text[], p_ask text, p_per_week int, p_email boolean)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ask text := nullif(btrim(left(coalesce(p_ask, ''), 160)), '');
  v_looking text[] := array(select distinct x from unnest(coalesce(p_looking_for, '{}'::text[])) x
                             where x in ('startups','investors','accelerators','talent') order by 1);
  v_was boolean; v_made int := 0;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if p_kind not in ('company','organization','investor','talent') then raise exception 'bad identity'; end if;
  if p_kind <> 'company' then p_company := null; end if;
  if p_kind <> 'organization' then p_org := null; end if;
  if not private.can_act_as(p_kind, p_company, p_org) then raise exception 'bad identity'; end if;
  if p_kind = 'talent' and not exists (select 1 from public.talent_profiles where user_id = v_uid and is_open) then
    raise exception 'talent profile paused';
  end if;
  if cardinality(v_looking) = 0 then raise exception 'pick who to meet'; end if;

  select enabled into v_was from public.intro_settings where user_id = v_uid;
  insert into public.intro_settings (user_id, enabled, identity_kind, company_id, organization_id, looking_for, weekly_ask,
                                     per_week, email_me)
  values (v_uid, coalesce(p_enabled, true), p_kind, p_company, p_org, v_looking, v_ask,
          greatest(1, least(3, coalesce(p_per_week, 2))), coalesce(p_email, true))
  on conflict (user_id) do update set enabled = excluded.enabled, identity_kind = excluded.identity_kind,
    company_id = excluded.company_id, organization_id = excluded.organization_id, looking_for = excluded.looking_for,
    weekly_ask = excluded.weekly_ask, per_week = excluded.per_week, email_me = excluded.email_me, updated_at = now();

  if coalesce(p_enabled, true) and not coalesce(v_was, false)
     and not exists (select 1 from public.intros i where i.week_start = private.intro_week() and v_uid in (i.user_a, i.user_b)) then
    v_made := private.run_intro_round(null, v_uid);
  end if;
  return v_made;
end $$;

-- How an intro looks from my side.
create or replace function private.intro_state(i public.intros, p_me uuid) returns text
language sql stable set search_path = '' as $$
  select case
    when i.a_answer = 'yes' and i.b_answer = 'yes' then 'matched'
    when (case when p_me = i.user_a then i.a_answer else i.b_answer end) = 'no' then 'passed'
    when now() >= i.expires_at then 'closed'
    when (case when p_me = i.user_a then i.a_answer else i.b_answer end) = 'yes' then 'waiting'
    else 'new' end;
$$;

-- My intros of the last twelve weeks. Never returns the other side's answer: only my own, and
-- "matched" once both said yes.
create or replace function public.my_intros()
returns table (id uuid, week_start date, other_id uuid, other jsonb, other_ask text, reasons jsonb, source text,
  team_note text, state text, conversation_id uuid, expires_at timestamptz, matched_at timestamptz,
  my_feedback text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.week_start,
         case when me then i.user_b else i.user_a end,
         case when me then private.actor_card(i.b_kind, i.b_company, i.b_org, i.user_b)
              else private.actor_card(i.a_kind, i.a_company, i.a_org, i.user_a) end,
         (select s.weekly_ask from public.intro_settings s where s.user_id = case when me then i.user_b else i.user_a end and s.enabled),
         case when me then i.reasons_for_a else i.reasons_for_b end,
         i.source, i.team_note,
         private.intro_state(i, auth.uid()),
         case when i.matched_at is not null then i.conversation_id end,
         i.expires_at, i.matched_at,
         case when me then i.a_feedback else i.b_feedback end,
         i.created_at
    from public.intros i
   cross join lateral (select i.user_a = auth.uid() as me) m
   where auth.uid() in (i.user_a, i.user_b)
     and i.week_start >= private.intro_week() - 84
     and (i.matched_at is not null or private.actor_listed(
           case when me then i.b_kind else i.a_kind end, case when me then i.b_company else i.a_company end,
           case when me then i.b_org else i.a_org end, case when me then i.user_b else i.user_a end))
   order by i.week_start desc, i.created_at desc
   limit 60;
$$;

-- Answer an intro: yes, or not now. Returns the state as I now see it. When both said yes, both
-- hear about it.
create or replace function public.answer_intro(p_intro uuid, p_yes boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); i public.intros; v_ans text := case when p_yes then 'yes' else 'no' end;
  ca jsonb; cb jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into i from public.intros where id = p_intro and v_uid in (user_a, user_b) for update;
  if i.id is null then raise exception 'not found'; end if;
  if i.matched_at is not null then return 'matched'; end if;
  if now() >= i.expires_at then raise exception 'intro closed'; end if;

  if v_uid = i.user_a then
    update public.intros set a_answer = v_ans, a_answered_at = now() where id = i.id returning * into i;
  else
    update public.intros set b_answer = v_ans, b_answered_at = now() where id = i.id returning * into i;
  end if;

  if i.a_answer = 'yes' and i.b_answer = 'yes' then
    update public.intros set matched_at = now() where id = i.id returning * into i;
    ca := private.actor_card(i.a_kind, i.a_company, i.a_org, i.user_a);
    cb := private.actor_card(i.b_kind, i.b_company, i.b_org, i.user_b);
    insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
    values
      (i.user_a, 'intro_match', 'اتفقتوا! إنت و' || private.card_name(cb, 'ar') || ' عايزين تتقابلوا',
       'المحادثة بينكم مفتوحة دلوقتي. ابدأ بسطرين عن نفسك واقترح ميعاد.',
       'It''s a match: you and ' || private.card_name(cb, 'en') || ' both want to meet',
       'Your conversation is open now. Start with two lines about you and suggest a time.', '/intros'),
      (i.user_b, 'intro_match', 'اتفقتوا! إنت و' || private.card_name(ca, 'ar') || ' عايزين تتقابلوا',
       'المحادثة بينكم مفتوحة دلوقتي. ابدأ بسطرين عن نفسك واقترح ميعاد.',
       'It''s a match: you and ' || private.card_name(ca, 'en') || ' both want to meet',
       'Your conversation is open now. Start with two lines about you and suggest a time.', '/intros');
  end if;
  return private.intro_state(i, v_uid);
end $$;

-- Write to a matched intro. Opens the conversation (already accepted on both sides: both said yes)
-- or continues it. Returns the conversation id.
create or replace function public.message_intro(p_intro uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); i public.intros; v_other uuid; v_conv uuid;
  v_body text := btrim(left(coalesce(p_body, ''), 4000)); v_me jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if v_body = '' then raise exception 'empty'; end if;
  select * into i from public.intros where id = p_intro and v_uid in (user_a, user_b) for update;
  if i.id is null or i.matched_at is null then raise exception 'not found'; end if;
  v_other := case when v_uid = i.user_a then i.user_b else i.user_a end;

  v_conv := coalesce(i.conversation_id, (select c.id from public.conversations c where c.pair_key = i.pair_key));
  if v_conv is null then
    insert into public.conversations (pair_key, created_by) values (i.pair_key, v_uid) returning id into v_conv;
  end if;
  insert into public.conversation_members (conversation_id, user_id, accepted, last_read_at)
  values (v_conv, v_uid, true, now()), (v_conv, v_other, true, null)
  on conflict (conversation_id, user_id) do update set accepted = true, declined_at = null;
  update public.intros set conversation_id = v_conv where id = i.id;

  perform public.send_message(v_conv, v_body);

  if (select count(*) from public.messages m where m.conversation_id = v_conv) = 1 then
    v_me := private.actor_card(case when v_uid = i.user_a then i.a_kind else i.b_kind end,
                               case when v_uid = i.user_a then i.a_company else i.b_company end,
                               case when v_uid = i.user_a then i.a_org else i.b_org end, v_uid);
    insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
    values (v_other, 'intro_message', private.card_name(v_me, 'ar') || ' كتبلك بعد التشبيك', left(v_body, 160),
            private.card_name(v_me, 'en') || ' wrote to you after your intro', left(v_body, 160), '/messages/' || v_conv);
  end if;
  return v_conv;
end $$;

-- After a match: did it help? Feeds the team's numbers and future matching.
create or replace function public.intro_feedback(p_intro uuid, p_value text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_value not in ('met','useful','not_useful') then raise exception 'bad feedback'; end if;
  update public.intros set a_feedback = case when user_a = auth.uid() then p_value else a_feedback end,
                           b_feedback = case when user_b = auth.uid() then p_value else b_feedback end
   where id = p_intro and auth.uid() in (user_a, user_b) and matched_at is not null;
  if not found then raise exception 'not found'; end if;
end $$;

-- New intros waiting for my answer (the feed's banner and the tab badge).
create or replace function public.intro_pending_count()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.intros i
   where auth.uid() in (i.user_a, i.user_b) and private.intro_state(i, auth.uid()) = 'new';
$$;

-- ---------------------------------------------------------------------------
-- The team
-- ---------------------------------------------------------------------------

-- Totals only: never who answered what.
create or replace function public.operator_intro_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'opted_in', (select count(*) from public.intro_settings where enabled),
    'eligible', (select count(*) from private.intro_people()),
    'by_kind', (select coalesce(jsonb_object_agg(kind, n), '{}') from (select kind, count(*) n from private.intro_people() group by kind) k),
    'weeks', (select coalesce(jsonb_agg(w order by w.week_start desc), '[]') from (
        select week_start, count(*) as intros, count(*) filter (where source = 'team') as by_team,
               count(*) filter (where matched_at is not null) as matched,
               count(*) filter (where (a_answer is not null)::int + (b_answer is not null)::int = 2) as both_answered,
               count(*) filter (where a_feedback in ('met','useful') or b_feedback in ('met','useful')) as helped
          from public.intros where week_start >= private.intro_week() - 84 group by week_start) w));
end $$;

-- Everyone the team can introduce by hand.
create or replace function public.operator_intro_people()
returns table (user_id uuid, kind text, card jsonb, country text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  return query select p.user_id, p.kind, private.actor_card(p.kind, p.company_id, p.organization_id, p.user_id), p.country
    from private.intro_people() p order by p.kind, p.user_id;
end $$;

-- A hand-made intro with a note from the team, shown to both.
create or replace function public.operator_make_intro(p_a uuid, p_b uuid, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  x private.intro_person; y private.intro_person; s record; v_id uuid;
  v_note text := nullif(btrim(left(coalesce(p_note, ''), 500)), ''); v_key text; v_week date := private.intro_week();
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  if p_a is null or p_b is null or p_a = p_b then raise exception 'pick two people'; end if;
  if p_a::text > p_b::text then select p_b, p_a into p_a, p_b; end if;
  select * into x from private.intro_people() where user_id = p_a;
  select * into y from private.intro_people() where user_id = p_b;
  if x.user_id is null or y.user_id is null then raise exception 'not eligible'; end if;
  v_key := p_a::text || ':' || p_b::text;
  if exists (select 1 from public.intros where pair_key = v_key)
     or exists (select 1 from public.conversations cv join public.conversation_members m on m.conversation_id = cv.id
                 where cv.pair_key = v_key and m.declined_at is not null) then
    raise exception 'cannot introduce';
  end if;
  select * into s from private.intro_score(x, y);
  insert into public.intros (week_start, pair_key, user_a, user_b, a_kind, a_company, a_org, b_kind, b_company, b_org,
                             score, reasons_for_a, reasons_for_b, source, team_note, expires_at)
  values (v_week, v_key, p_a, p_b, x.kind, x.company_id, x.organization_id, y.kind, y.company_id, y.organization_id,
          coalesce(s.score, 0), coalesce(s.for_a, '[]'), coalesce(s.for_b, '[]'), 'team', v_note,
          greatest(private.intro_week_end(v_week), now() + interval '3 days'))
  returning id into v_id;
  insert into public.notifications (user_id, kind, title_ar, body_ar, title_en, body_en, link)
  select u, 'intro_new', 'فريق تشبيك عايز يعرّفك على حد',
         'تعارف اختاره الفريق بنفسه. ردّك بيفضل بينك وبين تشبيك.',
         'The Tashbek team has an intro for you', 'An intro picked by the team. Your answer stays between you and Tashbek.', '/intros'
    from unnest(array[p_a, p_b]) u;
  return v_id;
end $$;

create or replace function public.operator_run_intro_round()
returns int language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_operator() then raise exception 'forbidden'; end if;
  return private.run_intro_round(null, null);
end $$;

-- For the intro email: each person with new intros this week, and who they are.
create or replace function public.worker_intro_digest(p_week date)
returns table (user_id uuid, email text, locale text, intros jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  return query
  select p.id, p.email, p.locale,
         jsonb_agg(jsonb_build_object(
           'other', case when i.user_a = p.id then private.actor_card(i.b_kind, i.b_company, i.b_org, i.user_b)
                         else private.actor_card(i.a_kind, i.a_company, i.a_org, i.user_a) end,
           'reasons', case when i.user_a = p.id then i.reasons_for_a else i.reasons_for_b end) order by i.score desc)
    from public.intros i
    join public.profiles p on p.id in (i.user_a, i.user_b)
    join public.intro_settings s on s.user_id = p.id and s.enabled and s.email_me
   where i.week_start = p_week and i.source = 'auto' and now() < i.expires_at
     and (case when i.user_a = p.id then i.a_answer else i.b_answer end) is null
     and p.email is not null and p.marketing_unsubscribed_at is null and not p.is_seed
   group by p.id, p.email, p.locale;
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function
  private.intro_week(timestamptz), private.intro_week_end(date), private.intro_people(), private.intro_rank(text),
  private.intro_category(text), private.stage_rounds(text), private.intro_score(private.intro_person, private.intro_person),
  private.run_intro_round(date, uuid), private.intro_state(public.intros, uuid)
  from public, anon, authenticated;
revoke execute on function
  public.save_intro_settings(boolean, text, uuid, uuid, text[], text, int, boolean), public.my_intros(),
  public.answer_intro(uuid, boolean), public.message_intro(uuid, text), public.intro_feedback(uuid, text),
  public.intro_pending_count(), public.operator_intro_overview(), public.operator_intro_people(),
  public.operator_make_intro(uuid, uuid, text), public.operator_run_intro_round(), public.worker_intro_digest(date)
  from public, anon;
revoke execute on function public.worker_intro_digest(date) from authenticated;
grant execute on function
  public.save_intro_settings(boolean, text, uuid, uuid, text[], text, int, boolean), public.my_intros(),
  public.answer_intro(uuid, boolean), public.message_intro(uuid, text), public.intro_feedback(uuid, text),
  public.intro_pending_count(), public.operator_intro_overview(), public.operator_intro_people(),
  public.operator_make_intro(uuid, uuid, text), public.operator_run_intro_round()
  to authenticated, service_role;
grant execute on function public.worker_intro_digest(date) to service_role;

-- ---------------------------------------------------------------------------
-- Schedule: Sunday 08:00 Cairo, an hour before the weekly digest.
-- ---------------------------------------------------------------------------
create or replace function private.cron_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  cairo timestamp := now() at time zone 'Africa/Cairo';
  site text := (select value from private.app_settings where key = 'site_url');
  secret text;
  waiting boolean;
begin
  if extract(hour from cairo) = 3 then
    insert into private.scheduler_runs (name, period_key) values ('nightly', to_char(cairo, 'YYYY-MM-DD'))
    on conflict do nothing;
    if found then perform private.enqueue('nightly', '{}'::jsonb); end if;
  end if;

  if extract(hour from cairo) = 10 then
    insert into private.scheduler_runs (name, period_key) values ('deadline_reminders', to_char(cairo, 'YYYY-MM-DD'))
    on conflict do nothing;
    if found then perform private.enqueue('deadline_reminders', '{}'::jsonb); end if;
  end if;

  if extract(dow from cairo) = 0 and extract(hour from cairo) = 8 then
    insert into private.scheduler_runs (name, period_key) values ('weekly_intros', to_char(cairo, 'IYYY-IW'))
    on conflict do nothing;
    if found then
      begin
        perform private.run_intro_round(null, null);
      exception when others then
        raise warning 'weekly intros failed: %', sqlerrm;
      end;
    end if;
  end if;

  if extract(dow from cairo) = 0 and extract(hour from cairo) = 9 then
    insert into private.scheduler_runs (name, period_key) values ('weekly_digest', to_char(cairo, 'IYYY-IW'))
    on conflict do nothing;
    if found then perform private.enqueue('weekly_digest', '{}'::jsonb); end if;
  end if;

  select exists (select 1 from public.job_queue where status = 'queued' and run_after <= now()) into waiting;
  if waiting and site is not null then
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'cron_secret';
    if secret is not null then
      perform net.http_post(
        url := site || '/api/cron/worker',
        headers := jsonb_build_object('Authorization', 'Bearer ' || secret, 'Content-Type', 'application/json'),
        body := '{}'::jsonb,
        timeout_milliseconds := 5000);
    end if;
  end if;
end $$;
revoke execute on function private.cron_tick() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The data export now includes Weekly Tashbek (my side only).
-- ---------------------------------------------------------------------------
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
       from public.notifications n where n.user_id = auth.uid()),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('as', p.actor_kind, 'kind', p.kind, 'body', p.body, 'link', p.link_url,
        'image', p.image_path, 'poll', p.poll_options, 'visibility', p.visibility, 'created_at', p.created_at)), '[]')
       from public.posts p where p.author_id = auth.uid()),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('post', c.post_id, 'body', c.body, 'created_at', c.created_at)), '[]')
       from public.post_comments c where c.author_id = auth.uid()),
    'reactions', (select coalesce(jsonb_agg(jsonb_build_object('post', r.post_id, 'kind', r.kind, 'created_at', r.created_at)), '[]')
       from public.post_reactions r where r.user_id = auth.uid()),
    'poll_votes', (select coalesce(jsonb_agg(jsonb_build_object('post', v.post_id, 'option', v.option)), '[]')
       from public.poll_votes v where v.user_id = auth.uid()),
    'follows', (select coalesce(jsonb_agg(jsonb_build_object('kind', f.target_kind, 'id', f.target_id, 'since', f.created_at)), '[]')
       from public.follows f where f.follower_id = auth.uid()),
    'messages_sent', (select coalesce(jsonb_agg(jsonb_build_object('conversation', m.conversation_id, 'body', m.body, 'sent_at', m.created_at)), '[]')
       from public.messages m where m.sender_id = auth.uid()),
    'weekly_tashbek_settings', (select to_jsonb(s) from public.intro_settings s where s.user_id = auth.uid()),
    'weekly_tashbek_intros', (select coalesce(jsonb_agg(jsonb_build_object('week', x.week_start,
        'with', x.other ->> 'name', 'state', x.state, 'feedback', x.my_feedback, 'created_at', x.created_at)), '[]')
       from public.my_intros() x)
  );
$$;
