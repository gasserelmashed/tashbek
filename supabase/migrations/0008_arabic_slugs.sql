-- Keep Arabic letters in slugs (company names are mostly Arabic): "مطبخ الحي" -> "مطبخ-الحي"
-- rather than a generic "item-1a2b3". Diacritics and tatweel are dropped; digits of both kinds kept.
create or replace function private.slugify(input text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(trim(both '-' from regexp_replace(
    regexp_replace(lower(coalesce(input, '')), '[ً-ْـ]', '', 'g'),
    '[^a-z0-9ء-ي٠-٩]+', '-', 'g')), ''), 'item');
$$;

-- Re-slug rows that got the old placeholder slug (the before-write trigger pins slugs, so bypass it once).
alter table public.companies disable trigger companies_before_write;
update public.companies set slug = private.unique_slug(company_name, 'companies') where slug ~ '^item(-[0-9a-f]{5})?$';
alter table public.companies enable trigger companies_before_write;
