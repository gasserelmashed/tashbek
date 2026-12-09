-- The V0 pivot replaces the earlier prototype schema entirely. Auth users are kept.
do $$
declare r record;
begin
  if exists (select 1 from cron.job where jobname = 'expire-intro-requests') then
    perform cron.unschedule('expire-intro-requests');
  end if;
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' loop
    execute format('drop table if exists public.%I cascade', r.relname);
  end loop;
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname <> 'rls_auto_enable' loop
    execute format('drop function if exists %s cascade', r.sig);
  end loop;
  for r in select t.typname from pg_type t join pg_namespace n on n.oid = t.typnamespace
           where n.nspname = 'public' and t.typtype = 'e' loop
    execute format('drop type if exists public.%I cascade', r.typname);
  end loop;
end $$;
drop schema if exists private cascade;
