-- 0043_update_cleaner_and_companies: change a cleaner's names and the companies they work for in one call.

-- Updates the cleaner, removes the company links that are no longer in the list, and adds the new
-- ones. A plpgsql function runs as one transaction, so if any step fails the names and the links
-- are both left as they were.
-- security invoker: the statements run as the caller, so the RLS policies on cleaners and
-- company_cleaners decide who may change them.
-- RLS on update hides rows instead of raising an error. So the function checks that the cleaner
-- row was changed, and raises insufficient_privilege (42501) if not. Without that check, a User
-- would get no error and the links would still be removed or added.
create or replace function public.update_cleaner_and_companies(
  p_cleaner_id  uuid,
  p_first_name  text,
  p_last_name   text,
  p_middle_name text default null,
  p_company_ids uuid[] default '{}'
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.cleaners
     set first_name  = p_first_name,
         middle_name = p_middle_name,
         last_name   = p_last_name
   where id = p_cleaner_id;

  if not found then
    raise exception 'Cleaner % not found or not allowed to change', p_cleaner_id
      using errcode = '42501';
  end if;

  delete from public.company_cleaners
   where cleaner_id = p_cleaner_id
     and company_id <> all (coalesce(p_company_ids, '{}'::uuid[]));

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct p_cleaner_id, company_id
  from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id
  on conflict (cleaner_id, company_id) do nothing;
end;
$$;

revoke execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[]) from public, anon;
grant  execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[]) to authenticated;
