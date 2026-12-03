-- 0050_update_cleaning_job: save a change to one cleaning job in one call (T3C-F49).
--
-- update_cleaning_job(p_job_id, p_payload) updates the job and its cleaning types and assigned
-- cleaners together, so either all of it is saved or none. The company and client of a job are not
-- changed here.
--
-- p_payload is a jsonb object:
--   schedule, cleaning_status_id, cleaning_type_ids[], est_hours, rate, notes (may be null),
--   pets (may be null or missing), cleaner_ids[] (may be empty or missing), contact_id, property_id
--
-- Cleaning types and cleaners are diffed: rows not chosen any more are deleted, missing ones are
-- inserted, the rest are left alone. A cleaner newly added must work for the job's company; one
-- already assigned stays even if they have left the company since.
--
-- security invoker: every statement runs as the caller, so the RLS policies decide who may write.
-- The permission check runs first, so a user without it gets 42501 whatever else is wrong.
-- Errors are plain English, with no ids:
--   42501 no permission; 22023 invalid or missing input; 23503 the job, a status, a cleaning type,
--   a cleaner, the contact or the property no longer exists or does not match.
create or replace function public.update_cleaning_job(p_job_id uuid, p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_client_id   uuid;
  v_company_id  uuid;
  v_status_id   uuid;
  v_schedule    timestamptz;
  v_est_hours   numeric;
  v_rate        numeric;
  v_contact_id  uuid;
  v_property_id uuid;
  v_type_ids    uuid[];
  v_cleaner_ids uuid[];
  v_new_ids     uuid[];
  v_found       integer;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;

  -- The job and its client's company. The job row is locked until the transaction ends.
  select j.client_id, cl.company_id
    into v_client_id, v_company_id
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  v_schedule    := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_status_id   := nullif(p_payload ->> 'cleaning_status_id', '')::uuid;
  v_est_hours   := nullif(p_payload ->> 'est_hours', '')::numeric;
  v_rate        := nullif(p_payload ->> 'rate', '')::numeric;
  v_contact_id  := nullif(p_payload ->> 'contact_id', '')::uuid;
  v_property_id := nullif(p_payload ->> 'property_id', '')::uuid;

  select coalesce(array_agg(distinct t.id::uuid) filter (where t.id is not null), '{}'::uuid[])
    into v_type_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaning_type_ids', '[]'::jsonb)) as t(id);

  select coalesce(array_agg(distinct c.id::uuid) filter (where c.id is not null), '{}'::uuid[])
    into v_cleaner_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaner_ids', '[]'::jsonb)) as c(id);

  if v_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;
  if v_est_hours is null or v_est_hours < 1 or v_est_hours > 24 or v_est_hours <> trunc(v_est_hours) then
    raise exception 'Estimated hours must be a whole number from 1 to 24' using errcode = '22023';
  end if;
  if v_rate is null or v_rate < 0 or v_rate > 99999999.99 then
    raise exception 'The rate must be from 0 to 99999999.99' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'notes', '')) > 2000 then
    raise exception 'Notes can be at most 2000 characters' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'pets', '')) > 500 then
    raise exception 'Pets can be at most 500 characters' using errcode = '22023';
  end if;

  if v_status_id is null
     or not exists (select 1 from public.cleaning_statuses where id = v_status_id) then
    raise exception 'That status is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  if cardinality(v_type_ids) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  select count(*) into v_found from public.cleaning_types where id = any(v_type_ids);
  if v_found <> cardinality(v_type_ids) then
    raise exception 'A cleaning type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  if v_property_id is null
     or not exists (
       select 1 from public.properties where id = v_property_id and client_id = v_client_id
     ) then
    raise exception 'That property does not belong to this client. Pick the property again.'
      using errcode = '23503';
  end if;
  if v_contact_id is null then
    raise exception 'Choose the contact' using errcode = '22023';
  end if;
  if not exists (
       select 1 from public.contacts where id = v_contact_id and client_id = v_client_id
     ) then
    raise exception 'That contact does not belong to this client. Pick the contact again.'
      using errcode = '23503';
  end if;

  -- Only cleaners not yet on the job must work for the company. The company_cleaners rows are
  -- locked (for share) until the transaction ends, as in create_cleaning_job.
  select coalesce(array_agg(c), '{}'::uuid[])
    into v_new_ids
    from unnest(v_cleaner_ids) as c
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
     set schedule           = v_schedule,
         cleaning_status_id = v_status_id,
         property_id        = v_property_id,
         contact_id         = v_contact_id,
         est_hours          = v_est_hours::integer,
         cleaners_needed    = greatest(1, cardinality(v_cleaner_ids)),
         rate               = v_rate,
         description        = nullif(trim(p_payload ->> 'notes'), ''),
         pets               = nullif(trim(p_payload ->> 'pets'), '')
   where id = p_job_id;

  delete from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_job_id and not (t.cleaning_type_id = any(v_type_ids));
  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
    select p_job_id, type_id from unnest(v_type_ids) as type_id
    on conflict (cleaning_job_id, cleaning_type_id) do nothing;

  delete from public.cleaning_job_assignments a
   where a.cleaning_job_id = p_job_id and not (a.cleaner_id = any(v_cleaner_ids));
  insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id)
    select p_job_id, cleaner_id from unnest(v_cleaner_ids) as cleaner_id
    on conflict (cleaning_job_id, cleaner_id) do nothing;

  return p_job_id;
end;
$$;

revoke execute on function public.update_cleaning_job(uuid, jsonb) from public, anon;
grant  execute on function public.update_cleaning_job(uuid, jsonb) to authenticated;
