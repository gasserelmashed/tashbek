-- Keep companies' funding and revenue private, and make the public company view read-only.
--
-- 1. public_companies exposed revenue_status and funding_raised to anyone with the site's public key.
--    They are dropped from the view. Owners still read them from public.companies (RLS: own row),
--    operators and the worker read them there too, and accelerators see them only for companies
--    that applied to their opportunity (public.org_applicants).
-- 2. The view is a simple single-table view, so Postgres made it updatable, and Supabase's default
--    privileges had granted anon/authenticated INSERT/UPDATE/DELETE on it. Because the view runs with
--    its owner's rights, those writes skipped RLS on companies. Only SELECT is granted now.

drop view public.public_companies;

create view public.public_companies with (security_invoker = false, security_barrier = true) as
  select id, slug, company_name, logo_url, website, country, city, founded_year, legal_status, team_size,
         one_liner, sectors, business_model, stage, customer_description, target_markets,
         currently_raising, needs, what_we_offer, languages,
         founder_name, founder_role, created_at, updated_at
    from public.companies
   where is_public and status = 'active';

revoke all on public.public_companies from public, anon, authenticated;
grant select on public.public_companies to anon, authenticated, service_role;
