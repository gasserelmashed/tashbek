-- 0020: posting rules per account type (governance for the network).
--
-- Each kind of account posts only what belongs to it, only into its own communities, and an
-- account the team hasn't vouched for has its first post reviewed before anyone sees it.
--
--   account (actor_kind)   post kinds                                                         communities (sectors tagged)
--   company (startup)      update launch milestone hiring fundraising win ask event insight  the company's own sectors
--   organization           update opportunity event win insight                              any
--   investor               insight event ask win                                             the investor's sectors of interest
--   talent                 update insight ask win                                            the talent's sectors
--   team (Tashbek)         every kind                                                         any
--   member (no profile)    can't post (comments and reactions only, as before)
--
-- First-post review: a startup without the verified mark and a talent profile have their first
-- post held (hidden_reason 'held_for_review') until the team shows it from /admin/social. Once one
-- post by that identity is visible, later posts go straight out. Accelerators (members of an
-- approved organization) and approved investors are already vetted, so they aren't held.
--
-- Guided posts: posts.details holds the answers to the per-account form for each kind (multiple
-- choice and short fields, see src/lib/post-templates.ts). The app keeps only known keys and values;
-- the database checks the shape (an object of short strings or short lists, at most 2 KB).
--
-- Additive and safe for the live site: one new nullable column, no table or existing function
-- changes; rows that already exist are untouched (rules apply to new posts and to edits that change
-- kind or sectors).
-- The same kinds are mirrored in src/lib/social.ts (POST_KINDS_BY_ACTOR) for the composer; a test
-- checks the two stay equal.

alter table public.posts add column if not exists details jsonb
  constraint post_details_shape check (details is null or (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 2000));
comment on column public.posts.details is
  'Answers to the guided form for this kind of post (choices and short fields). Shape checked by private.posts_govern().';

create or replace function private.post_kinds_for(p_actor text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_actor
    when 'company' then array['update','launch','milestone','hiring','fundraising','win','ask','event','insight']
    when 'organization' then array['update','opportunity','event','win','insight']
    when 'investor' then array['insight','event','ask','win']
    when 'talent' then array['update','insight','ask','win']
    when 'team' then array['update','launch','milestone','hiring','fundraising','win','ask','event','insight','opportunity']
    else array[]::text[] end;
$$;

-- The communities an identity may post into; null means any.
create or replace function private.actor_post_sectors(p_actor text, p_company uuid, p_user uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select case p_actor
    when 'company' then coalesce((select c.sectors from public.companies c where c.id = p_company), array[]::text[])
    when 'investor' then coalesce((select i.sectors from public.investor_profiles i where i.user_id = p_user), array[]::text[])
    when 'talent' then coalesce((select t.sectors from public.talent_profiles t where t.user_id = p_user), array[]::text[])
    else null end;
$$;

-- Does a new post from this identity wait for the team? Only unverified startups and talent, and
-- only until one of their posts is visible.
create or replace function private.actor_needs_review(p_actor text, p_company uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_actor = 'company' then
      not exists (select 1 from public.company_verifications v where v.company_id = p_company)
      and not exists (select 1 from public.posts p where p.actor_kind = 'company' and p.company_id = p_company and p.hidden_at is null)
    when p_actor = 'talent' then
      not exists (select 1 from public.posts p where p.actor_kind = 'talent' and p.author_id = p_user and p.hidden_at is null)
    else false end;
$$;

revoke execute on function private.post_kinds_for(text), private.actor_post_sectors(text, uuid, uuid),
  private.actor_needs_review(text, uuid, uuid) from public, anon;
grant execute on function private.post_kinds_for(text), private.actor_post_sectors(text, uuid, uuid),
  private.actor_needs_review(text, uuid, uuid) to authenticated, service_role;

-- Runs after posts_before_write (triggers fire in name order), so author and identity are settled.
create or replace function private.posts_govern() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_trusted boolean := private.is_operator() or private.is_worker() or coalesce(current_setting('tashbek.moderation', true), '') = 'on';
  v_allowed text[];
begin
  -- Guided answers: each value is a short string, or a short list of short strings.
  if new.details is not null and exists (
       select 1 from jsonb_each(new.details) e
        where not ((jsonb_typeof(e.value) = 'string' and char_length(e.value #>> '{}') between 1 and 120)
                   or (jsonb_typeof(e.value) = 'array' and jsonb_array_length(e.value) between 1 and 6
                       and not exists (select 1 from jsonb_array_elements(e.value) x
                                        where jsonb_typeof(x) <> 'string' or char_length(x #>> '{}') not between 1 and 40)))
          or char_length(e.key) > 40) then
    raise exception 'bad details';
  end if;
  if v_trusted then return new; end if;
  if tg_op = 'INSERT' or new.kind is distinct from old.kind then
    if not (new.kind = any (private.post_kinds_for(new.actor_kind))) then
      raise exception 'kind not allowed for this account';
    end if;
  end if;
  if tg_op = 'INSERT' or new.sectors is distinct from old.sectors then
    v_allowed := private.actor_post_sectors(new.actor_kind, new.company_id, new.author_id);
    if v_allowed is not null and not (new.sectors <@ v_allowed) then
      raise exception 'community outside your sectors';
    end if;
  end if;
  if tg_op = 'INSERT' and private.actor_needs_review(new.actor_kind, new.company_id, new.author_id) then
    new.hidden_at := now();
    new.hidden_reason := 'held_for_review';
  end if;
  return new;
end $$;
revoke execute on function private.posts_govern() from public, anon, authenticated;
create trigger posts_govern before insert or update on public.posts
  for each row execute function private.posts_govern();

-- What the signed-in person may post as each of their identities, for the composer.
create or replace function public.my_posting_rules()
returns table (actor_kind text, company_id uuid, organization_id uuid, kinds text[], sectors text[], review_first boolean)
language sql stable security definer set search_path = '' as $$
  select i.actor_kind, i.company_id, i.organization_id,
         private.post_kinds_for(i.actor_kind),
         private.actor_post_sectors(i.actor_kind, i.company_id, auth.uid()),
         private.actor_needs_review(i.actor_kind, i.company_id, auth.uid())
    from public.my_social_identities() i
   where auth.uid() is not null;
$$;
revoke execute on function public.my_posting_rules() from public, anon;
grant execute on function public.my_posting_rules() to authenticated;

-- The team's review queue: first posts held until someone shows them.
create or replace function public.operator_review_queue()
returns table (post_id uuid, kind text, body text, sectors text[], actor jsonb, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.kind, p.body, p.sectors,
         private.actor_card(p.actor_kind, p.company_id, p.organization_id, p.author_id), p.created_at
    from public.posts p
   where private.is_operator() and p.hidden_at is not null and p.hidden_reason = 'held_for_review'
   order by p.created_at
   limit 200;
$$;
revoke execute on function public.operator_review_queue() from public, anon;
grant execute on function public.operator_review_queue() to authenticated;
