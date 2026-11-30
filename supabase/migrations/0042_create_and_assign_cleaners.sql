-- 0042_create_and_assign_cleaners: add a cleaner and link the companies they work for in one call.

-- Inserts the cleaner, then one company_cleaners row per distinct company, and returns the new id.
-- A plpgsql function runs as one transaction, so if any insert fails (for example a company id
-- that does not exist) the cleaner is not saved either.
-- security invoker: the inserts run as the caller, so the RLS policies on cleaners and
-- company_cleaners decide who may create. A User gets an error and nothing is saved.
create or replace function public.create_and_assign_cleaners(
  p_first_name  text,
  p_last_name   text,
  p_middle_name text default null,
  p_company_ids uuid[] default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cleaner_id uuid;
begin
  insert into public.cleaners (first_name, middle_name, last_name)
  values (p_first_name, p_middle_name, p_last_name)
  returning id into v_cleaner_id;

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct v_cleaner_id, company_id
  from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id;

  return v_cleaner_id;
end;
$$;

revoke execute on function public.create_and_assign_cleaners(text, text, text, uuid[]) from public, anon;
grant  execute on function public.create_and_assign_cleaners(text, text, text, uuid[]) to authenticated;
