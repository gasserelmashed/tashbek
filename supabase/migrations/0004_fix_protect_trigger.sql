-- PL/pgSQL does not short-circuit AND, so reading new.verified on a profiles row
-- failed every profile update. Branch on the table first.
create or replace function public.protect_system_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.role()) in ('authenticated', 'anon') then
    if tg_table_name = 'profiles' then
      if new.verification_tier is distinct from old.verification_tier
        or new.completed_collaborations is distinct from old.completed_collaborations
        or new.response_rate is distinct from old.response_rate
        or new.median_reply_hours is distinct from old.median_reply_hours
        or new.inbound_load is distinct from old.inbound_load
        or new.auth_user_id is distinct from old.auth_user_id then
        raise exception 'system-managed columns cannot be changed';
      end if;
    elsif tg_table_name = 'organizations' then
      if new.verified is distinct from old.verified or new.claimed is distinct from old.claimed then
        raise exception 'system-managed columns cannot be changed';
      end if;
    end if;
  end if;
  return new;
end $$;
