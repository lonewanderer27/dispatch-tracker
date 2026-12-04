-- 0059_set_cleaning_job_cleaners: the list changes a job's assignees in a popup
-- (set_cleaning_job_cleaners). It follows update_cleaning_job's rules: whoever may update a job may
-- change its cleaners; a cleaner newly added must work for the job's company; cleaners_needed is
-- kept at least 1 and at the number of cleaners. The change applies only while the job still has
-- the cleaners the user saw, so a stale popup cannot overwrite a newer change (40001).
create or replace function public.set_cleaning_job_cleaners(
  p_job_id              uuid,
  p_expected_cleaner_ids uuid[],
  p_cleaner_ids         uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_company_id uuid;
  v_new_ids    uuid[];
  v_found      integer;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;

  select c.company_id into v_company_id
    from public.cleaning_jobs j
    join public.clients c on c.id = j.client_id
   where j.id = p_job_id;
  if not found then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  -- The popup's cleaners must still be the job's cleaners (compared as sets).
  if (select coalesce(array_agg(a.cleaner_id order by a.cleaner_id), '{}'::uuid[])
        from public.cleaning_job_assignments a where a.cleaning_job_id = p_job_id)
     is distinct from
     (select coalesce(array_agg(c order by c), '{}'::uuid[])
        from unnest(coalesce(p_expected_cleaner_ids, '{}'::uuid[])) as c) then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  -- Only cleaners not yet on the job must work for the company (locked as in update_cleaning_job).
  select coalesce(array_agg(c), '{}'::uuid[])
    into v_new_ids
    from unnest(coalesce(p_cleaner_ids, '{}'::uuid[])) as c
   where not exists (
     select 1 from public.cleaning_job_assignments a
      where a.cleaning_job_id = p_job_id and a.cleaner_id = c
   );
  if cardinality(v_new_ids) > 0 then
    perform 1
      from public.company_cleaners cc
     where cc.company_id = v_company_id and cc.cleaner_id = any(v_new_ids)
       for share;
    select count(*) into v_found
      from public.company_cleaners cc
     where cc.company_id = v_company_id and cc.cleaner_id = any(v_new_ids);
    if v_found <> cardinality(v_new_ids) then
      raise exception 'Some cleaners do not work for this company. Remove them and try again.'
        using errcode = '23503';
    end if;
  end if;

  update public.cleaning_jobs
     set cleaners_needed = greatest(1, cardinality(coalesce(p_cleaner_ids, '{}'::uuid[])))
   where id = p_job_id;

  delete from public.cleaning_job_assignments a
   where a.cleaning_job_id = p_job_id
     and not (a.cleaner_id = any(coalesce(p_cleaner_ids, '{}'::uuid[])));
  insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id)
    select p_job_id, cleaner_id from unnest(coalesce(p_cleaner_ids, '{}'::uuid[])) as cleaner_id
    on conflict (cleaning_job_id, cleaner_id) do nothing;
end;
$$;

revoke execute on function public.set_cleaning_job_cleaners(uuid, uuid[], uuid[]) from public, anon;
grant  execute on function public.set_cleaning_job_cleaners(uuid, uuid[], uuid[]) to authenticated;
