-- 0067_assign_subcontractor_company: set the whole list of subcontractors of a company in one call
-- (T3C-B61). The Edit Company page picks them all at once.
--
-- p_child_company_ids is the FULL set: listed companies are linked to the parent, companies that were
-- linked but are not listed are unlinked, an empty list unlinks all. Calling it twice is a no-op.
-- A subcontractor never has subcontractors here, so no loop can form.
--
-- security invoker: every statement runs as the caller, so the RLS policies decide who may write.
-- The permission check runs first. Errors are plain English, with no ids:
--   42501 no permission; 22004 a missing parent, list or list item;
--   23503 the parent or a listed company no longer exists;
--   23514 the parent is in its own list, a listed company works for another company or has
--   subcontractors of its own, or the parent works for a company.
create or replace function public.assign_subcontractor_company(
  p_parent_company_id uuid,
  p_child_company_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_children         uuid[];
  v_parent_works_for uuid;
  v_found            integer;
begin
  if not public.has_permission('companies', 'update') then
    raise exception 'You do not have permission to change companies' using errcode = '42501';
  end if;

  if p_parent_company_id is null
     or p_child_company_ids is null
     or exists (select 1 from unnest(p_child_company_ids) as c where c is null) then
    raise exception 'A company and a list of subcontractors are required' using errcode = '22004';
  end if;

  -- The list without duplicates.
  v_children := array(select distinct c from unnest(p_child_company_ids) as c);

  if p_parent_company_id = any (v_children) then
    raise exception 'A company cannot be its own subcontractor' using errcode = '23514';
  end if;

  -- Lock the parent, the listed companies and the parent's current subcontractors, in id order,
  -- until the transaction ends. Two calls over the same companies take turns.
  perform 1
    from public.companies
   where id = p_parent_company_id
      or id = any (v_children)
      or works_for_company_id = p_parent_company_id
   order by id
     for update;

  select works_for_company_id into v_parent_works_for
    from public.companies where id = p_parent_company_id;
  if not found then
    raise exception 'That company no longer exists' using errcode = '23503';
  end if;

  select count(*) into v_found from public.companies where id = any (v_children);
  if v_found <> coalesce(cardinality(v_children), 0) then
    raise exception 'One of the subcontractors no longer exists' using errcode = '23503';
  end if;

  if coalesce(cardinality(v_children), 0) > 0 then
    if v_parent_works_for is not null then
      raise exception 'A company that works for another company cannot have subcontractors'
        using errcode = '23514';
    end if;
    if exists (
      select 1 from public.companies
       where id = any (v_children)
         and works_for_company_id is not null
         and works_for_company_id <> p_parent_company_id
    ) then
      raise exception 'A company in this list already works for another company. Remove it from there first'
        using errcode = '23514';
    end if;
    if exists (select 1 from public.companies where works_for_company_id = any (v_children)) then
      raise exception 'A company in this list has subcontractors of its own' using errcode = '23514';
    end if;
  end if;

  -- Unlink the ones no longer listed, then link the listed ones.
  update public.companies
     set works_for_company_id = null
   where works_for_company_id = p_parent_company_id
     and not (id = any (v_children));

  update public.companies
     set works_for_company_id = p_parent_company_id
   where id = any (v_children)
     and works_for_company_id is distinct from p_parent_company_id;
end;
$$;

revoke execute on function public.assign_subcontractor_company(uuid, uuid[]) from public, anon;
grant  execute on function public.assign_subcontractor_company(uuid, uuid[]) to authenticated;
