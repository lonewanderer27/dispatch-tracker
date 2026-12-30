-- 0111_cleaning_jobs_total_rate:
-- Rename cleaning_jobs.rate -> total_rate so schemas, RPCs, and callers unambiguously treat it
-- as the job's total flat price (CAD), not an hourly rate.

-- 1. Rename column & check constraint on cleaning_jobs, and document column semantics.
alter table public.cleaning_jobs rename column rate to total_rate;
alter table public.cleaning_jobs rename constraint cleaning_jobs_rate_check to cleaning_jobs_total_rate_check;

comment on column public.cleaning_jobs.total_rate is
  'Total flat rate for the cleaning job in CAD (not an hourly rate).';

-- 2. Update create_cleaning_job to read and store total_rate.
create or replace function public.create_cleaning_job(p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_client            jsonb := p_payload -> 'client';
  v_contact           jsonb := p_payload -> 'contact';
  v_property          jsonb := p_payload -> 'property';
  v_company_id        uuid;
  v_schedule          timestamptz;
  v_hours             numeric;
  v_total_rate        numeric;
  v_sqft              double precision;
  v_name              text;
  v_type_ids          uuid[];
  v_cleaner_ids       uuid[];
  v_recurring_type_id uuid;
  v_effective_from    date;
  v_effective_to      date;
  v_effective_period  daterange;
  v_found             integer;
  v_client_id         uuid;
  v_contact_id        uuid;
  v_property_id       uuid;
  v_job_id            uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create') then
    raise exception 'You do not have permission to create cleaning jobs' using errcode = '42501';
  end if;

  v_company_id := nullif(p_payload ->> 'company_id', '')::uuid;
  v_schedule := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_hours := nullif(p_payload ->> 'hours', '')::numeric;
  v_total_rate := nullif(p_payload ->> 'total_rate', '')::numeric;
  v_recurring_type_id := nullif(p_payload ->> 'recurring_type_id', '')::uuid;
  v_effective_from := public.parse_iso_date_param(p_payload ->> 'effective_from', 'Effective start date');
  v_effective_to := public.parse_iso_date_param(p_payload ->> 'effective_to', 'Effective end date');

  select coalesce(array_agg(distinct t.id::uuid) filter (where t.id is not null), '{}'::uuid[])
    into v_type_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaning_type_ids', '[]'::jsonb)) as t(id);

  select coalesce(array_agg(distinct c.id::uuid) filter (where c.id is not null), '{}'::uuid[])
    into v_cleaner_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaner_ids', '[]'::jsonb)) as c(id);

  if v_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;
  if v_company_id is null
     or not exists (select 1 from public.companies where id = v_company_id) then
    raise exception 'That company no longer exists' using errcode = '23503';
  end if;
  if v_hours is null or v_hours < 1 or v_hours > 24 or v_hours <> trunc(v_hours) then
    raise exception 'Hours must be a whole number from 1 to 24' using errcode = '22023';
  end if;
  if v_total_rate is null or v_total_rate < 0 or v_total_rate > 99999999.99 then
    raise exception 'The total rate must be from 0 to 99999999.99' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'notes', '')) > 2000 then
    raise exception 'Notes can be at most 2000 characters' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'pets', '')) > 500 then
    raise exception 'Pets can be at most 500 characters' using errcode = '22023';
  end if;

  if v_recurring_type_id is null and (v_effective_from is not null or v_effective_to is not null) then
    raise exception 'Choose a recurring type when setting an effective period' using errcode = '22023';
  end if;
  if v_recurring_type_id is not null
     and not exists (select 1 from public.recurring_types where id = v_recurring_type_id) then
    raise exception 'That recurring type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;
  if v_effective_from is not null and v_effective_to is not null and v_effective_from > v_effective_to then
    raise exception 'Effective end date cannot be before the start date' using errcode = '22023';
  end if;

  if v_recurring_type_id is not null then
    if not public.has_permission('recurring_cleaning_jobs', 'create') then
      raise exception 'You do not have permission to create recurring cleaning jobs' using errcode = '42501';
    end if;
    v_effective_period := case
      when v_effective_from is null and v_effective_to is null then null
      when v_effective_from is not null and v_effective_to is null then daterange(v_effective_from, null, '[)')
      when v_effective_from is null and v_effective_to is not null then daterange(null, v_effective_to, '(]')
      else daterange(v_effective_from, v_effective_to, '[]')
    end;
  end if;

  if cardinality(v_type_ids) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  select count(*) into v_found from public.cleaning_types where id = any(v_type_ids);
  if v_found <> cardinality(v_type_ids) then
    raise exception 'A cleaning type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  perform 1
    from public.company_cleaners cc
   where cc.company_id = v_company_id and cc.cleaner_id = any(v_cleaner_ids)
   for share;
  select count(*) into v_found
    from public.company_cleaners cc
   where cc.company_id = v_company_id and cc.cleaner_id = any(v_cleaner_ids);
  if v_found <> cardinality(v_cleaner_ids) then
    raise exception 'Some cleaners do not work for this company any more. Remove them and try again.'
      using errcode = '23503';
  end if;

  if nullif(v_client ->> 'id', '') is not null then
    v_client_id := (v_client ->> 'id')::uuid;
    if not exists (
      select 1 from public.clients where id = v_client_id and company_id = v_company_id
    ) then
      raise exception 'That client is not in the chosen company. Pick the client again.'
        using errcode = '23503';
    end if;
  else
    v_name := trim(v_client ->> 'name');
    if nullif(v_name, '') is null then
      raise exception 'The client name is required' using errcode = '22023';
    end if;
    if char_length(v_name) > 201 then
      raise exception 'The client name is too long' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.clients
       where company_id = v_company_id and lower(btrim(name)) = lower(btrim(v_name))
    ) then
      raise exception 'A client with this name already exists for this company. Pick them from the list.'
        using errcode = '23505';
    end if;
    insert into public.clients (company_id, name)
    values (v_company_id, v_name)
    returning id into v_client_id;
  end if;

  if nullif(v_contact ->> 'id', '') is not null then
    v_contact_id := (v_contact ->> 'id')::uuid;
    if not exists (
      select 1 from public.contacts where id = v_contact_id and client_id = v_client_id
    ) then
      raise exception 'That contact does not belong to this client. Pick the contact again.'
        using errcode = '23503';
    end if;
  else
    if nullif(trim(v_contact ->> 'first_name'), '') is null
       or nullif(trim(v_contact ->> 'last_name'), '') is null then
      raise exception 'The contact name is required' using errcode = '22023';
    end if;
    if char_length(trim(v_contact ->> 'first_name')) > 100
       or char_length(trim(v_contact ->> 'last_name')) > 100 then
      raise exception 'The contact name is too long' using errcode = '22023';
    end if;
    if char_length(trim(v_contact ->> 'contact_no')) > 50 then
      raise exception 'The contact number is too long' using errcode = '22023';
    end if;
    if char_length(trim(coalesce(v_contact ->> 'messenger_link', ''))) > 500 then
      raise exception 'The Messenger link is too long' using errcode = '22023';
    end if;
    if char_length(trim(coalesce(v_contact ->> 'whatsapp', ''))) > 50 then
      raise exception 'The WhatsApp number is too long' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.contacts
       where client_id = v_client_id
         and lower(btrim(first_name)) = lower(btrim(v_contact ->> 'first_name'))
         and lower(btrim(last_name)) = lower(btrim(v_contact ->> 'last_name'))
         and coalesce(btrim(contact_no), '') = coalesce(btrim(v_contact ->> 'contact_no'), '')
    ) then
      raise exception 'This contact already exists for this client. Pick them from the list.'
        using errcode = '23505';
    end if;
    insert into public.contacts (client_id, first_name, last_name, contact_no, messenger_link, whatsapp)
    values (
      v_client_id,
      trim(v_contact ->> 'first_name'),
      trim(v_contact ->> 'last_name'),
      nullif(trim(v_contact ->> 'contact_no'), ''),
      nullif(trim(v_contact ->> 'messenger_link'), ''),
      nullif(trim(v_contact ->> 'whatsapp'), '')
    )
    returning id into v_contact_id;
  end if;

  if nullif(v_property ->> 'id', '') is not null then
    v_property_id := (v_property ->> 'id')::uuid;
    if not exists (
      select 1 from public.properties where id = v_property_id and client_id = v_client_id
    ) then
      raise exception 'That property does not belong to this client. Pick the property again.'
        using errcode = '23503';
    end if;
  else
    if nullif(v_property ->> 'property_type_id', '') is null then
      raise exception 'Choose the property type' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.property_types
       where id = (v_property ->> 'property_type_id')::uuid
    ) then
      raise exception 'That property type is no longer available' using errcode = '23503';
    end if;
    v_sqft := nullif(trim(coalesce(v_property ->> 'sqft', '')), '')::double precision;
    if v_sqft is not null and (v_sqft < 1 or v_sqft > 1000000) then
      raise exception 'Square feet must be from 1 to 1000000' using errcode = '22023';
    end if;
    if nullif(trim(v_property ->> 'address_line_1'), '') is null
       or nullif(trim(v_property ->> 'city'), '') is null
       or nullif(trim(v_property ->> 'province_state'), '') is null
       or nullif(trim(v_property ->> 'postal_code'), '') is null then
      raise exception 'The property address, city, province or state and postal code are required'
        using errcode = '22023';
    end if;
    if char_length(trim(v_property ->> 'address_line_1')) > 200
       or char_length(trim(coalesce(v_property ->> 'address_line_2', ''))) > 200 then
      raise exception 'The property address is too long' using errcode = '22023';
    end if;
    if char_length(trim(v_property ->> 'city')) > 100
       or char_length(trim(v_property ->> 'province_state')) > 100 then
      raise exception 'The city or province is too long' using errcode = '22023';
    end if;
    if char_length(trim(v_property ->> 'postal_code')) > 20 then
      raise exception 'The postal code is too long' using errcode = '22023';
    end if;
    if upper(trim(coalesce(v_property ->> 'country_code', ''))) !~ '^[A-Z]{2}$' then
      raise exception 'Use the 2 letter country code, for example CA' using errcode = '22023';
    end if;
    if char_length(coalesce(v_property ->> 'parking_instructions', '')) > 1000 then
      raise exception 'Parking instructions can be at most 1000 characters' using errcode = '22023';
    end if;

    insert into public.properties (
      client_id, property_type_id, sqft, address_line_1, address_line_2, city,
      province_state, postal_code, country_code, parking_instructions
    )
    values (
      v_client_id,
      (v_property ->> 'property_type_id')::uuid,
      v_sqft,
      trim(v_property ->> 'address_line_1'),
      nullif(trim(v_property ->> 'address_line_2'), ''),
      trim(v_property ->> 'city'),
      trim(v_property ->> 'province_state'),
      trim(v_property ->> 'postal_code'),
      upper(trim(v_property ->> 'country_code')),
      nullif(trim(v_property ->> 'parking_instructions'), '')
    )
    returning id into v_property_id;
  end if;

  insert into public.cleaning_jobs (
    schedule, client_id, property_id, contact_id, hours, cleaners_needed, total_rate, description, pets
  )
  values (
    v_schedule,
    v_client_id,
    v_property_id,
    v_contact_id,
    v_hours::integer,
    greatest(1, cardinality(v_cleaner_ids)),
    v_total_rate,
    nullif(trim(p_payload ->> 'notes'), ''),
    nullif(trim(p_payload ->> 'pets'), '')
  )
  returning id into v_job_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_job_id, type_id from unnest(v_type_ids) as type_id;

  insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id)
  select v_job_id, cleaner_id from unnest(v_cleaner_ids) as cleaner_id;

  if v_recurring_type_id is not null then
    insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period)
    values (v_job_id, v_recurring_type_id, v_effective_period);
  end if;

  return v_job_id;
end;
$$;

-- 3. Update update_cleaning_job to read and store total_rate.
create or replace function public.update_cleaning_job(p_job_id uuid, p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_booked_id         constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id      constant uuid := '10000000-0000-0000-0000-000000000002';
  v_in_prog_id        constant uuid := '10000000-0000-0000-0000-000000000003';
  v_cancelled_id      constant uuid := '10000000-0000-0000-0000-000000000005';
  v_client_id         uuid;
  v_company_id        uuid;
  v_current_status_id uuid;
  v_current_hours     integer;
  v_status_id         uuid;
  v_schedule          timestamptz;
  v_hours             numeric;
  v_total_rate        numeric;
  v_contact_id        uuid;
  v_property_id       uuid;
  v_type_ids          uuid[];
  v_cleaner_ids       uuid[];
  v_new_ids           uuid[];
  v_recurring_type_id uuid;
  v_effective_from    date;
  v_effective_to      date;
  v_effective_period  daterange;
  v_found             integer;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;

  select j.client_id, cl.company_id, j.cleaning_status_id, j.hours
    into v_client_id, v_company_id, v_current_status_id, v_current_hours
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if v_current_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;

  v_schedule          := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_status_id         := nullif(p_payload ->> 'cleaning_status_id', '')::uuid;
  v_hours             := nullif(p_payload ->> 'hours', '')::numeric;
  v_total_rate        := nullif(p_payload ->> 'total_rate', '')::numeric;
  v_contact_id        := nullif(p_payload ->> 'contact_id', '')::uuid;
  v_property_id       := nullif(p_payload ->> 'property_id', '')::uuid;
  v_recurring_type_id := nullif(p_payload ->> 'recurring_type_id', '')::uuid;
  v_effective_from    := public.parse_iso_date_param(p_payload ->> 'effective_from', 'Effective start date');
  v_effective_to      := public.parse_iso_date_param(p_payload ->> 'effective_to', 'Effective end date');

  select coalesce(array_agg(distinct t.id::uuid) filter (where t.id is not null), '{}'::uuid[])
    into v_type_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaning_type_ids', '[]'::jsonb)) as t(id);

  select coalesce(array_agg(distinct c.id::uuid) filter (where c.id is not null), '{}'::uuid[])
    into v_cleaner_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaner_ids', '[]'::jsonb)) as c(id);

  if v_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;
  if v_hours is null or v_hours < 1 or v_hours > 24 or v_hours <> trunc(v_hours) then
    raise exception 'Hours must be a whole number from 1 to 24' using errcode = '22023';
  end if;
  if v_current_status_id not in (v_booked_id, v_confirmed_id)
     and v_hours::integer is distinct from v_current_hours then
    raise exception 'Hours can only be modified while the cleaning job is Booked or Confirmed'
      using errcode = '22023';
  end if;
  if v_total_rate is null or v_total_rate < 0 or v_total_rate > 99999999.99 then
    raise exception 'The total rate must be from 0 to 99999999.99' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'notes', '')) > 2000 then
    raise exception 'Notes can be at most 2000 characters' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'pets', '')) > 500 then
    raise exception 'Pets can be at most 500 characters' using errcode = '22023';
  end if;

  if v_recurring_type_id is null and (v_effective_from is not null or v_effective_to is not null) then
    raise exception 'Choose a recurring type when setting an effective period' using errcode = '22023';
  end if;
  if v_recurring_type_id is not null
     and not exists (select 1 from public.recurring_types where id = v_recurring_type_id) then
    raise exception 'That recurring type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;
  if v_effective_from is not null and v_effective_to is not null and v_effective_from > v_effective_to then
    raise exception 'Effective end date cannot be before the start date' using errcode = '22023';
  end if;

  if v_status_id is null
     or not exists (select 1 from public.cleaning_statuses where id = v_status_id) then
    raise exception 'That status is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;
  if v_status_id = v_cancelled_id
     and v_current_status_id not in (v_booked_id, v_confirmed_id, v_in_prog_id) then
    raise exception 'Only Booked, Confirmed, or In Progress cleaning jobs can be cancelled' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_payload ->> 'cancellation_reason', ''))) > 500 then
    raise exception 'Cancellation reason can be at most 500 characters' using errcode = '22023';
  end if;
  if v_status_id <> v_cancelled_id
     and nullif(trim(coalesce(p_payload ->> 'cancellation_reason', '')), '') is not null then
    raise exception 'Only cancelled cleaning jobs can have a cancellation reason' using errcode = '22023';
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
     set schedule            = v_schedule,
         cleaning_status_id  = v_status_id,
         property_id         = v_property_id,
         contact_id          = v_contact_id,
         hours               = v_hours::integer,
         cleaners_needed     = greatest(1, cardinality(v_cleaner_ids)),
         total_rate          = v_total_rate,
         description         = nullif(trim(p_payload ->> 'notes'), ''),
         pets                = nullif(trim(p_payload ->> 'pets'), ''),
         cancellation_reason = case
           when v_status_id = v_cancelled_id then nullif(trim(coalesce(p_payload ->> 'cancellation_reason', '')), '')
           else null
         end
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

  if v_recurring_type_id is null then
    if exists (select 1 from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id) then
      if not public.has_permission('recurring_cleaning_jobs', 'delete') then
        raise exception 'You do not have permission to remove recurring settings' using errcode = '42501';
      end if;
      delete from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id;
    end if;
  else
    if not public.has_permission('recurring_cleaning_jobs', 'create')
       or not public.has_permission('recurring_cleaning_jobs', 'update') then
      raise exception 'You do not have permission to change recurring settings' using errcode = '42501';
    end if;
    v_effective_period := case
      when v_effective_from is null and v_effective_to is null then null
      when v_effective_from is not null and v_effective_to is null then daterange(v_effective_from, null, '[)')
      when v_effective_from is null and v_effective_to is not null then daterange(null, v_effective_to, '(]')
      else daterange(v_effective_from, v_effective_to, '[]')
    end;
    insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period)
    values (p_job_id, v_recurring_type_id, v_effective_period)
    on conflict (cleaning_job_id) do update
      set recurring_type_id = excluded.recurring_type_id,
          effective_period  = excluded.effective_period;
  end if;

  return p_job_id;
end;
$$;

-- 4. Update schedule_next_cleaning_job and reschedule_cancelled_cleaning_job to copy total_rate.
create or replace function public.schedule_next_cleaning_job(
  p_source_job_id uuid,
  p_schedule      timestamptz,
  p_time_zone     text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id     constant uuid := '10000000-0000-0000-0000-000000000005';
  v_src              record;
  v_rec              record;
  v_tz               text;
  v_schedule_date    date;
  v_lower_inc        date;
  v_upper_inc        date;
  v_effective_period daterange;
  v_new_id           uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create')
     or not public.has_permission('recurring_cleaning_jobs', 'create')
     or not public.has_permission('recurring_cleaning_jobs', 'update') then
    raise exception 'You do not have permission to schedule recurring cleaning jobs'
      using errcode = '42501';
  end if;

  if p_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;

  if p_schedule < now() then
    raise exception 'The next cleaning date and time cannot be in the past' using errcode = '22023';
  end if;

  v_tz := nullif(trim(coalesce(p_time_zone, '')), '');
  if v_tz is null then
    select nullif(trim(preferred_time_zone), '')
      into v_tz
      from public.profiles
     where id = auth.uid();
  end if;
  v_tz := coalesce(v_tz, 'America/Edmonton');
  if not exists (select 1 from pg_timezone_names where name = v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  select j.*
    into v_src
    from public.cleaning_jobs j
   where j.id = p_source_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if v_src.cleaning_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs must be rescheduled instead of duplicated'
      using errcode = '22023';
  end if;

  if p_schedule <= v_src.schedule then
    raise exception 'The next cleaning date and time must be after the current cleaning job'
      using errcode = '22023';
  end if;

  select r.*
    into v_rec
    from public.recurring_cleaning_jobs r
   where r.cleaning_job_id = p_source_job_id
     for update of r;
  if not found then
    raise exception 'That cleaning job is not marked as recurring' using errcode = '22023';
  end if;

  if v_rec.next_cleaning_job_id is not null then
    raise exception 'The next cleaning job has already been scheduled' using errcode = '23505';
  end if;

  v_effective_period := v_rec.effective_period;
  if v_rec.effective_period is not null then
    v_schedule_date := (p_schedule at time zone v_tz)::date;
    v_lower_inc := case
      when lower_inf(v_rec.effective_period) then null
      when lower_inc(v_rec.effective_period) then lower(v_rec.effective_period)
      else lower(v_rec.effective_period) + 1
    end;
    v_upper_inc := case
      when upper_inf(v_rec.effective_period) then null
      when upper_inc(v_rec.effective_period) then upper(v_rec.effective_period)
      else upper(v_rec.effective_period) - 1
    end;

    if v_lower_inc is not null and v_schedule_date < v_lower_inc then
      v_lower_inc := v_schedule_date;
    end if;
    if v_upper_inc is not null and v_schedule_date > v_upper_inc then
      v_upper_inc := v_schedule_date;
    end if;

    v_effective_period := case
      when v_lower_inc is null and v_upper_inc is null then null
      when v_lower_inc is not null and v_upper_inc is null then daterange(v_lower_inc, null, '[)')
      when v_lower_inc is null and v_upper_inc is not null then daterange(null, v_upper_inc, '(]')
      else daterange(v_lower_inc, v_upper_inc, '[]')
    end;
  end if;

  insert into public.cleaning_jobs (
    schedule, client_id, property_id, contact_id, hours, cleaners_needed, total_rate, pets, description
  )
  values (
    p_schedule,
    v_src.client_id,
    v_src.property_id,
    v_src.contact_id,
    v_src.hours,
    1,
    v_src.total_rate,
    v_src.pets,
    v_src.description
  )
  returning id into v_new_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_new_id, t.cleaning_type_id
    from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_source_job_id;

  insert into public.recurring_cleaning_jobs (cleaning_job_id, series_id, recurring_type_id, effective_period)
  values (v_new_id, v_rec.series_id, v_rec.recurring_type_id, v_effective_period);

  update public.recurring_cleaning_jobs
     set next_cleaning_job_id = v_new_id,
         effective_period     = v_effective_period
   where id = v_rec.id;

  return v_new_id;
end;
$$;

create or replace function public.reschedule_cancelled_cleaning_job(
  p_source_job_id uuid,
  p_schedule      timestamptz,
  p_time_zone     text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id     constant uuid := '10000000-0000-0000-0000-000000000005';
  v_src              record;
  v_rec              record;
  v_has_rec          boolean := false;
  v_tz               text;
  v_schedule_date    date;
  v_lower_inc        date;
  v_upper_inc        date;
  v_effective_period daterange;
  v_new_id           uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create')
     or not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to reschedule cleaning jobs'
      using errcode = '42501';
  end if;

  if p_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;

  if p_schedule < now() then
    raise exception 'The rescheduled date and time cannot be in the past' using errcode = '22023';
  end if;

  v_tz := nullif(trim(coalesce(p_time_zone, '')), '');
  if v_tz is null then
    select nullif(trim(preferred_time_zone), '')
      into v_tz
      from public.profiles
     where id = auth.uid();
  end if;
  v_tz := coalesce(v_tz, 'America/Edmonton');
  if not exists (select 1 from pg_timezone_names where name = v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  select j.*
    into v_src
    from public.cleaning_jobs j
   where j.id = p_source_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if v_src.cleaning_status_id <> v_cancelled_id then
    raise exception 'Only cancelled cleaning jobs can be rescheduled' using errcode = '22023';
  end if;

  if v_src.rescheduled_to_job_id is not null then
    raise exception 'This cancelled cleaning job has already been rescheduled' using errcode = '23505';
  end if;

  select r.*
    into v_rec
    from public.recurring_cleaning_jobs r
   where r.cleaning_job_id = p_source_job_id;
  v_has_rec := found;

  if v_has_rec and not public.has_permission('recurring_cleaning_jobs', 'create') then
    raise exception 'You do not have permission to reschedule recurring cleaning jobs'
      using errcode = '42501';
  end if;

  insert into public.cleaning_jobs (
    schedule, client_id, property_id, contact_id, hours, cleaners_needed, total_rate, pets, description
  )
  values (
    p_schedule,
    v_src.client_id,
    v_src.property_id,
    v_src.contact_id,
    v_src.hours,
    1,
    v_src.total_rate,
    v_src.pets,
    v_src.description
  )
  returning id into v_new_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_new_id, t.cleaning_type_id
    from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_source_job_id;

  if v_has_rec then
    v_effective_period := v_rec.effective_period;
    if v_rec.effective_period is not null then
      v_schedule_date := (p_schedule at time zone v_tz)::date;
      v_lower_inc := case
        when lower_inf(v_rec.effective_period) then null
        when lower_inc(v_rec.effective_period) then lower(v_rec.effective_period)
        else lower(v_rec.effective_period) + 1
      end;
      v_upper_inc := case
        when upper_inf(v_rec.effective_period) then null
        when upper_inc(v_rec.effective_period) then upper(v_rec.effective_period)
        else upper(v_rec.effective_period) - 1
      end;

      if v_lower_inc is not null and v_schedule_date < v_lower_inc then
        v_lower_inc := v_schedule_date;
      end if;
      if v_upper_inc is not null and v_schedule_date > v_upper_inc then
        v_upper_inc := v_schedule_date;
      end if;

      v_effective_period := case
        when v_lower_inc is null and v_upper_inc is null then null
        when v_lower_inc is not null and v_upper_inc is null then daterange(v_lower_inc, null, '[)')
        when v_lower_inc is null and v_upper_inc is not null then daterange(null, v_upper_inc, '(]')
        else daterange(v_lower_inc, v_upper_inc, '[]')
      end;
    end if;

    insert into public.recurring_cleaning_jobs (cleaning_job_id, series_id, recurring_type_id, effective_period)
    values (v_new_id, v_rec.series_id, v_rec.recurring_type_id, v_effective_period);
  end if;

  perform set_config('app.rescheduling_job_id', p_source_job_id::text, true);
  update public.cleaning_jobs
     set rescheduled_to_job_id = v_new_id
   where id = p_source_job_id;
  perform set_config('app.rescheduling_job_id', '', true);

  return v_new_id;
end;
$$;

-- 5. Update get_cleaning_jobs to return and sort by total_rate.
drop function if exists public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]);

create function public.get_cleaning_jobs(
  p_cleaner_ids         uuid[]    default null,
  p_company_ids         uuid[]    default null,
  p_client_ids          uuid[]    default null,
  p_cleaning_type_ids   uuid[]    default null,
  p_cleaning_status_ids uuid[]    default null,
  p_feedback_search     text      default null,
  p_ratings             integer[] default null,
  p_date_range          text      default null,
  p_date_from           date      default null,
  p_date_to             date      default null,
  p_time_zone           text      default 'America/Edmonton',
  p_sort_by             text      default 'schedule',
  p_sort_dir            text      default 'desc',
  p_page                integer   default 1,
  p_page_size           integer   default 10,
  p_search              text      default null,
  p_uninvoiced_only     boolean   default false,
  p_recurring_type_ids  uuid[]    default null,
  p_payment_statuses    text[]    default null
)
returns table (
  id                     uuid,
  schedule               timestamptz,
  total_rate             numeric,
  pets                   text,
  description            text,
  status_name            text,
  client_id              uuid,
  client_name            text,
  company_id             uuid,
  company_name           text,
  company_color          text,
  status_color           text,
  address                text,
  contact_no             text,
  whatsapp               text,
  messenger_link         text,
  cleaners               jsonb,
  cleaning_types         jsonb,
  feedbacks              jsonb,
  avg_rating             numeric,
  status_id              uuid,
  recurring_type_id      uuid,
  recurring_type_name    text,
  recurring_type_color   text,
  payment_status         text,
  payment_percent        integer,
  payment_invoice_id     uuid,
  payment_invoice_number text,
  payment_invoice_total  numeric,
  payment_paid_amount    numeric,
  cancellation_reason    text,
  rescheduled_to_job_id  uuid,
  hours                  integer,
  effective_hours        numeric,
  extension_count        bigint,
  total_count            bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_size   integer := least(greatest(coalesce(p_page_size, 10), 1), 100);
  v_offset integer := (greatest(coalesce(p_page, 1), 1) - 1) * v_size;
  v_search text := nullif(trim(p_feedback_search), '');
  v_any    text := nullif(trim(p_search), '');
  v_tz     text := coalesce(p_time_zone, 'America/Edmonton');
  v_today  timestamp;
  v_from   timestamptz;
  v_to     timestamptz;
begin
  if p_sort_by is null or p_sort_by not in ('schedule', 'client', 'status', 'cleaning_type', 'recurring_type', 'payment_status', 'rating', 'total_rate', 'hours') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;
  if p_payment_statuses is not null and exists (
    select 1
      from unnest(p_payment_statuses) as ps
     where ps is null or ps not in ('no_invoice', 'draft', 'awaiting_payment', 'partial', 'paid')
  ) then
    raise exception 'invalid payment status filter' using errcode = '22023';
  end if;

  if not public.is_valid_time_zone(v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  v_today := date_trunc('day', now() at time zone v_tz);
  if p_date_range is not null then
    case p_date_range
      when 'next_month' then
        v_from := (date_trunc('month', v_today) + interval '1 month') at time zone v_tz;
        v_to   := (date_trunc('month', v_today) + interval '2 months') at time zone v_tz;
      when 'current_week' then
        v_from := date_trunc('week', v_today) at time zone v_tz;
        v_to   := (date_trunc('week', v_today) + interval '7 days') at time zone v_tz;
      when 'current_month' then
        v_from := date_trunc('month', v_today) at time zone v_tz;
        v_to   := (date_trunc('month', v_today) + interval '1 month') at time zone v_tz;
      when 'last_3_months' then
        v_from := (v_today - interval '3 months') at time zone v_tz;
        v_to   := (v_today + interval '1 day') at time zone v_tz;
      when 'last_6_months' then
        v_from := (v_today - interval '6 months') at time zone v_tz;
        v_to   := (v_today + interval '1 day') at time zone v_tz;
      when 'custom' then
        if p_date_from is not null and p_date_to is not null and p_date_from > p_date_to then
          raise exception 'date range starts after it ends' using errcode = '22023';
        end if;
        v_from := p_date_from::timestamp at time zone v_tz;
        v_to   := (p_date_to + 1)::timestamp at time zone v_tz;
      else
        raise exception 'invalid date range: %', p_date_range using errcode = '22023';
    end case;
  end if;

  return query
  with ranked as (
    select
      j.id,
      count(*) over () as total_count,
      row_number() over (
        order by
          case when p_sort_by = 'schedule' and p_sort_dir = 'asc'  then j.schedule end asc  nulls last,
          case when p_sort_by = 'schedule' and p_sort_dir = 'desc' then j.schedule end desc nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'asc'  then lower(c.name) end asc  nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'desc' then lower(c.name) end desc nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'asc'  then s.sort_order end asc  nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'desc' then s.sort_order end desc nulls last,
          case when p_sort_by = 'cleaning_type' and p_sort_dir = 'asc' then (
            select string_agg(ct.name, ', ' order by ct.name)
            from public.cleaning_job_cleaning_types jct
            join public.cleaning_types ct on ct.id = jct.cleaning_type_id
            where jct.cleaning_job_id = j.id) end asc nulls last,
          case when p_sort_by = 'cleaning_type' and p_sort_dir = 'desc' then (
            select string_agg(ct.name, ', ' order by ct.name)
            from public.cleaning_job_cleaning_types jct
            join public.cleaning_types ct on ct.id = jct.cleaning_type_id
            where jct.cleaning_job_id = j.id) end desc nulls last,
          case when p_sort_by = 'recurring_type' and p_sort_dir = 'asc'  then rt.sort_order end asc  nulls last,
          case when p_sort_by = 'recurring_type' and p_sort_dir = 'desc' then rt.sort_order end desc nulls last,
          case when p_sort_by = 'payment_status' and p_sort_dir = 'asc'  then sort_ps.rank end asc  nulls first,
          case when p_sort_by = 'payment_status' and p_sort_dir = 'desc' then sort_ps.rank end desc nulls last,
          case when p_sort_by = 'hours' and p_sort_dir = 'asc'  then coalesce(sort_hr.new_hours, j.hours::numeric) end asc  nulls last,
          case when p_sort_by = 'hours' and p_sort_dir = 'desc' then coalesce(sort_hr.new_hours, j.hours::numeric) end desc nulls last,
          case when p_sort_by = 'total_rate' and p_sort_dir = 'asc'  then j.total_rate end asc  nulls last,
          case when p_sort_by = 'total_rate' and p_sort_dir = 'desc' then j.total_rate end desc nulls last,
          case when p_sort_by = 'rating' and p_sort_dir = 'asc' then (
            select avg(f.rating) from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id) end asc nulls last,
          case when p_sort_by = 'rating' and p_sort_dir = 'desc' then (
            select avg(f.rating) from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id) end desc nulls last,
          j.schedule desc,
          j.id
      ) as pos
    from public.cleaning_jobs j
    join public.clients c on c.id = j.client_id
    join public.cleaning_statuses s on s.id = j.cleaning_status_id
    left join public.recurring_cleaning_jobs rj on rj.cleaning_job_id = j.id
    left join public.recurring_types rt on rt.id = rj.recurring_type_id
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where p_sort_by = 'hours'
         and d.cleaning_job_id = j.id
       order by d.created_at desc, d.new_hours desc, d.id desc
       limit 1
    ) sort_hr on true
    left join lateral (
      select
        case
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 'draft'
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000003'
               or (inv.total > 0 and inv.paid_amount >= inv.total) then 'paid'
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000005'
               or inv.paid_amount > 0 then 'partial'
          else 'awaiting_payment'
        end as status,
        case
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 100
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000003'
               or (inv.total > 0 and inv.paid_amount >= inv.total) then 400
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000005'
               or (inv.paid_amount > 0 and inv.total > 0)
            then 200 + greatest(1, least(99, round(inv.paid_amount / inv.total * 100)::integer))
          else 200
        end as rank
      from public.invoice_cleaning_jobs icj
      join public.invoices inv on inv.id = icj.invoice_id
      where (p_sort_by = 'payment_status' or coalesce(cardinality(p_payment_statuses), 0) > 0)
        and icj.cleaning_job_id = j.id
        and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
      order by
        case inv.invoice_status_id
          when '20000000-0000-0000-0000-000000000003' then 1
          when '20000000-0000-0000-0000-000000000005' then 2
          when '20000000-0000-0000-0000-000000000002' then 3
          else 4
        end,
        inv.invoice_date desc,
        inv.updated_at desc
      limit 1
    ) sort_ps on true
    where (v_from is null or j.schedule >= v_from)
      and (v_to is null or j.schedule < v_to)
      and (coalesce(cardinality(p_client_ids), 0) = 0 or j.client_id = any (p_client_ids))
      and (coalesce(cardinality(p_company_ids), 0) = 0 or c.company_id = any (p_company_ids))
      and (coalesce(cardinality(p_cleaner_ids), 0) = 0 or exists (
            select 1 from public.cleaning_job_assignments a
            where a.cleaning_job_id = j.id and a.cleaner_id = any (p_cleaner_ids)))
      and (coalesce(cardinality(p_cleaning_status_ids), 0) = 0
           or j.cleaning_status_id = any (p_cleaning_status_ids))
      and (coalesce(cardinality(p_cleaning_type_ids), 0) = 0 or exists (
            select 1 from public.cleaning_job_cleaning_types jct
            where jct.cleaning_job_id = j.id and jct.cleaning_type_id = any (p_cleaning_type_ids)))
      and (coalesce(cardinality(p_recurring_type_ids), 0) = 0
           or rj.recurring_type_id = any (p_recurring_type_ids))
      and (coalesce(cardinality(p_payment_statuses), 0) = 0
           or coalesce(sort_ps.status, 'no_invoice') = any (p_payment_statuses))
      and (not coalesce(p_uninvoiced_only, false) or not exists (
            select 1
              from public.invoice_cleaning_jobs icj
              join public.invoices inv on inv.id = icj.invoice_id
             where icj.cleaning_job_id = j.id
               and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'))
      and (v_any is null or strpos(lower(coalesce(j.pets, '')), lower(v_any)) > 0
           or strpos(lower(coalesce(j.description, '')), lower(v_any)) > 0
           or exists (
             select 1 from public.properties pr
              where pr.id = j.property_id
                and (strpos(lower(pr.address_line_1), lower(v_any)) > 0
                  or strpos(lower(coalesce(pr.address_line_2, '')), lower(v_any)) > 0
                  or strpos(lower(pr.city), lower(v_any)) > 0
                  or strpos(lower(pr.province_state), lower(v_any)) > 0
                  or strpos(lower(pr.postal_code), lower(v_any)) > 0))
           or exists (
             select 1 from public.cleaning_feedbacks f
              where f.cleaning_job_id = j.id
                and strpos(lower(coalesce(f.feedback, '')), lower(v_any)) > 0))
      and (v_search is null or exists (
            select 1 from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id
              and strpos(lower(f.feedback), lower(v_search)) > 0))
      and (coalesce(cardinality(p_ratings), 0) = 0 or exists (
            select 1 from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id and f.rating = any (p_ratings)))
  )
  select
    j.id,
    j.schedule,
    j.total_rate,
    j.pets,
    j.description,
    s.name,
    c.id,
    c.name,
    co.id,
    co.name,
    co.color_motif,
    s.color_motif,
    public.get_complete_address_for_property_id(j.property_id),
    nullif(btrim(k.contact_no), ''),
    nullif(btrim(k.whatsapp), ''),
    nullif(btrim(k.messenger_link), ''),
    (select coalesce(jsonb_agg(jsonb_build_object('cleaner_id', g.cleaner_id, 'full_name', g.full_name)
                              order by g.full_name), '[]'::jsonb)
       from public.get_cleaners_for_cleaning_job_id(j.id) g),
    (select coalesce(jsonb_agg(jsonb_build_object('id', ct.id, 'name', ct.name, 'color', ct.color_motif)
                              order by ct.name), '[]'::jsonb)
       from public.cleaning_job_cleaning_types jct
       join public.cleaning_types ct on ct.id = jct.cleaning_type_id
      where jct.cleaning_job_id = j.id),
    (select coalesce(jsonb_agg(jsonb_build_object('rating', f.rating, 'feedback', f.feedback,
                                                  'created_at', f.created_at)
                              order by f.created_at desc, f.id), '[]'::jsonb)
       from public.get_client_feedbacks_for_cleaning_job_id(j.id) f),
    (select round(avg(f.rating), 1) from public.cleaning_feedbacks f
      where f.cleaning_job_id = j.id),
    j.cleaning_status_id,
    rj.recurring_type_id,
    rt.name,
    rt.color_motif,
    case
      when pi.id is null then 'no_invoice'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 'draft'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000003'
           or (pi.total > 0 and pi.paid_amount >= pi.total) then 'paid'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000005'
           or pi.paid_amount > 0 then 'partial'
      else 'awaiting_payment'
    end as payment_status,
    case
      when pi.id is null or pi.invoice_status_id = '20000000-0000-0000-0000-000000000001' then null
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000003'
           or (pi.total > 0 and pi.paid_amount >= pi.total) then 100
      when pi.paid_amount > 0 and pi.total > 0
        then greatest(1, least(99, round(pi.paid_amount / pi.total * 100)::integer))
      else 0
    end as payment_percent,
    pi.id as payment_invoice_id,
    pi.invoice_number as payment_invoice_number,
    pi.total as payment_invoice_total,
    pi.paid_amount as payment_paid_amount,
    j.cancellation_reason,
    j.rescheduled_to_job_id,
    j.hours,
    trim_scale(coalesce(hd.latest_new_hours, j.hours::numeric)) as effective_hours,
    coalesce(hd.extension_count, 0::bigint) as extension_count,
    r.total_count
  from ranked r
  join public.cleaning_jobs j on j.id = r.id
  join public.clients c on c.id = j.client_id
  join public.companies co on co.id = c.company_id
  join public.cleaning_statuses s on s.id = j.cleaning_status_id
  left join public.contacts k on k.id = j.contact_id
  left join public.recurring_cleaning_jobs rj on rj.cleaning_job_id = j.id
  left join public.recurring_types rt on rt.id = rj.recurring_type_id
  left join lateral (
    select
      (array_agg(d.new_hours order by d.created_at desc, d.new_hours desc, d.id desc))[1] as latest_new_hours,
      count(*)::bigint as extension_count
    from public.cleaning_jobs_hour_durations d
    where d.cleaning_job_id = j.id
  ) hd on true
  left join lateral (
    select
      inv.id,
      inv.invoice_number,
      inv.invoice_status_id,
      inv.total,
      inv.paid_amount
    from public.invoice_cleaning_jobs icj
    join public.invoices inv on inv.id = icj.invoice_id
    where icj.cleaning_job_id = j.id
      and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
    order by
      case inv.invoice_status_id
        when '20000000-0000-0000-0000-000000000003' then 1
        when '20000000-0000-0000-0000-000000000005' then 2
        when '20000000-0000-0000-0000-000000000002' then 3
        else 4
      end,
      inv.invoice_date desc,
      inv.updated_at desc
    limit 1
  ) pi on true
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

revoke execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]) from public, anon;
grant  execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]) to authenticated;

-- 6. Update dashboard KPI, worklist, and lost-vs-saved RPCs to reference total_rate.
create or replace function public.get_dashboard_kpis(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  prev_from               date,
  prev_to                 date,
  invoiced_revenue        numeric,
  prev_invoiced_revenue   numeric,
  cash_collected          numeric,
  prev_cash_collected     numeric,
  new_clients             bigint,
  prev_new_clients        bigint,
  outstanding_receivables numeric,
  overdue_receivables     numeric,
  unbilled_revenue        numeric,
  unbilled_job_count      bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz             text := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_draft_id       constant uuid := '20000000-0000-0000-0000-000000000001';
  v_sent_id        constant uuid := '20000000-0000-0000-0000-000000000002';
  v_void_id        constant uuid := '20000000-0000-0000-0000-000000000004';
  v_partial_id     constant uuid := '20000000-0000-0000-0000-000000000005';
  v_done_id        constant uuid := '10000000-0000-0000-0000-000000000004';
  v_is_full_months boolean :=
    p_date_from = date_trunc('month', p_date_from)::date
    and p_date_to = (date_trunc('month', p_date_to) + interval '1 month - 1 day')::date;
  v_months         integer :=
    (extract(year from p_date_to)::integer - extract(year from p_date_from)::integer) * 12
    + extract(month from p_date_to)::integer - extract(month from p_date_from)::integer + 1;
  v_days           integer := (p_date_to - p_date_from) + 1;
  v_prev_from_date date    := case
    when v_is_full_months then (p_date_from - make_interval(months => v_months))::date
    else p_date_from - v_days
  end;
  v_prev_to_date   date    := p_date_from - 1;
  v_from           timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to             timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
  v_prev_from      timestamptz := v_prev_from_date::timestamp at time zone v_tz;
  v_today          date        := (now() at time zone v_tz)::date;
begin
  return query
  with inv as (
    select
      coalesce(sum(i.subtotal) filter (where i.invoice_date between p_date_from and p_date_to), 0)::numeric as cur_rev,
      coalesce(sum(i.subtotal) filter (where i.invoice_date between v_prev_from_date and v_prev_to_date), 0)::numeric as prev_rev
    from public.invoices i
    where i.invoice_status_id not in (v_draft_id, v_void_id)
      and i.invoice_date between v_prev_from_date and p_date_to
  ),
  pay as (
    select
      coalesce(sum(p.amount) filter (where p.paid_on between p_date_from and p_date_to), 0)::numeric as cur_cash,
      coalesce(sum(p.amount) filter (where p.paid_on between v_prev_from_date and v_prev_to_date), 0)::numeric as prev_cash
    from public.payments p
    where p.paid_on between v_prev_from_date and p_date_to
  ),
  cli as (
    select
      count(*) filter (where cl.created_at >= v_from and cl.created_at < v_to)::bigint as cur_cli,
      count(*) filter (where cl.created_at >= v_prev_from and cl.created_at < v_from)::bigint as prev_cli
    from public.clients cl
    where cl.created_at >= v_prev_from
      and cl.created_at < v_to
  ),
  rec as (
    select
      coalesce(sum(i.total - i.paid_amount), 0)::numeric as outstanding,
      coalesce(sum(i.total - i.paid_amount) filter (where i.due_date < v_today), 0)::numeric as overdue
    from public.invoices i
    where i.invoice_status_id in (v_sent_id, v_partial_id)
  ),
  unbilled as (
    select
      coalesce(sum(j.total_rate), 0)::numeric as total_rate,
      count(*)::bigint as job_count
    from public.cleaning_jobs j
    where j.cleaning_status_id = v_done_id
      and not exists (
        select 1
        from public.invoice_cleaning_jobs icj
        join public.invoices inv2 on inv2.id = icj.invoice_id
        where icj.cleaning_job_id = j.id
          and inv2.invoice_status_id <> v_void_id
      )
  )
  select
    v_prev_from_date,
    v_prev_to_date,
    inv.cur_rev,
    inv.prev_rev,
    pay.cur_cash,
    pay.prev_cash,
    cli.cur_cli,
    cli.prev_cli,
    rec.outstanding,
    rec.overdue,
    unbilled.total_rate,
    unbilled.job_count
  from inv, pay, cli, rec, unbilled;
end;
$$;

create or replace function public.get_dashboard_worklists(
  p_time_zone text    default 'America/Edmonton',
  p_limit     integer default 5
)
returns table (
  understaffed_count              bigint,
  understaffed_items              jsonb,
  past_not_done_count             bigint,
  past_not_done_items             jsonb,
  done_not_invoiced_count         bigint,
  done_not_invoiced_total         numeric,
  done_not_invoiced_items         jsonb,
  cancelled_not_rescheduled_count bigint,
  cancelled_not_rescheduled_items jsonb
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz           text := public.dashboard_validate_tz(p_time_zone);
  v_now          timestamptz := now();
  v_booked_id    constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id constant uuid := '10000000-0000-0000-0000-000000000002';
  v_done_id      constant uuid := '10000000-0000-0000-0000-000000000004';
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_void_id      constant uuid := '20000000-0000-0000-0000-000000000004';
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'Limit must be between 1 and 50' using errcode = '22023';
  end if;

  return query
  with understaffed_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      coalesce(ac.assigned_count, 0) as assigned_count,
      j.cleaners_needed,
      count(*) over () as total_count
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    left join lateral (
      select count(*)::integer as assigned_count
      from public.cleaning_job_assignments a
      where a.cleaning_job_id = j.id
    ) ac on true
    where j.cleaning_status_id in (v_booked_id, v_confirmed_id)
      and j.schedule >= v_now
      and coalesce(ac.assigned_count, 0) < j.cleaners_needed
    order by j.schedule asc, j.id asc
    limit p_limit
  ),
  understaffed_agg as (
    select
      coalesce(max(u.total_count), 0)::bigint as cnt,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', u.id,
            'schedule', u.schedule,
            'client_name', u.client_name,
            'assigned_count', u.assigned_count,
            'cleaners_needed', u.cleaners_needed
          )
          order by u.schedule asc, u.id asc
        ),
        '[]'::jsonb
      ) as items
    from understaffed_rows u
  ),
  past_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      cs.name as status_name,
      cs.color_motif as status_color,
      count(*) over () as total_count
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    join public.cleaning_statuses cs on cs.id = j.cleaning_status_id
    where j.cleaning_status_id not in (v_done_id, v_cancelled_id)
      and j.schedule < v_now
    order by j.schedule desc, j.id asc
    limit p_limit
  ),
  past_agg as (
    select
      coalesce(max(p.total_count), 0)::bigint as cnt,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'schedule', p.schedule,
            'client_name', p.client_name,
            'status_name', p.status_name,
            'status_color', p.status_color
          )
          order by p.schedule desc, p.id asc
        ),
        '[]'::jsonb
      ) as items
    from past_rows p
  ),
  uninvoiced_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      j.total_rate,
      count(*) over () as total_count,
      sum(j.total_rate) over () as total_amount
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    where j.cleaning_status_id = v_done_id
      and not exists (
        select 1
        from public.invoice_cleaning_jobs icj
        join public.invoices inv on inv.id = icj.invoice_id
        where icj.cleaning_job_id = j.id
          and inv.invoice_status_id <> v_void_id
      )
    order by j.schedule desc, j.id asc
    limit p_limit
  ),
  uninvoiced_agg as (
    select
      coalesce(max(u.total_count), 0)::bigint as cnt,
      coalesce(max(u.total_amount), 0)::numeric as total_rate,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', u.id,
            'schedule', u.schedule,
            'client_name', u.client_name,
            'total_rate', u.total_rate
          )
          order by u.schedule desc, u.id asc
        ),
        '[]'::jsonb
      ) as items
    from uninvoiced_rows u
  ),
  cancelled_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      j.cancellation_reason,
      j.total_rate,
      count(*) over () as total_count
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    where j.cleaning_status_id = v_cancelled_id
      and j.rescheduled_to_job_id is null
    order by j.schedule desc, j.id asc
    limit p_limit
  ),
  cancelled_agg as (
    select
      coalesce(max(c.total_count), 0)::bigint as cnt,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', c.id,
            'schedule', c.schedule,
            'client_name', c.client_name,
            'cancellation_reason', c.cancellation_reason,
            'total_rate', c.total_rate
          )
          order by c.schedule desc, c.id asc
        ),
        '[]'::jsonb
      ) as items
    from cancelled_rows c
  )
  select
    ua.cnt, ua.items,
    pa.cnt, pa.items,
    ia.cnt, ia.total_rate, ia.items,
    ca.cnt, ca.items
  from understaffed_agg ua, past_agg pa, uninvoiced_agg ia, cancelled_agg ca;
end;
$$;

create or replace function public.get_dashboard_lost_vs_saved_revenue(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  month_start   date,
  saved_revenue numeric,
  lost_revenue  numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz           text        := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_from         timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to           timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
  v_m_start      date        := date_trunc('month', p_date_from)::date;
  v_m_end        date        := date_trunc('month', p_date_to)::date;
begin
  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  cancels as (
    select
      date_trunc('month', u.created_at at time zone v_tz)::date as m_start,
      coalesce(sum(j.total_rate) filter (where j.rescheduled_to_job_id is not null), 0)::numeric as saved,
      coalesce(sum(j.total_rate) filter (where j.rescheduled_to_job_id is null), 0)::numeric as lost
    from public.cleaning_job_updates u
    join public.cleaning_jobs j on j.id = u.cleaning_job_id
    where u.new_status_id = v_cancelled_id
      and u.created_at >= v_from
      and u.created_at < v_to
      and j.cleaning_status_id = v_cancelled_id
    group by 1
  )
  select
    m.m_start,
    coalesce(c.saved, 0)::numeric,
    coalesce(c.lost, 0)::numeric
  from months m
  left join cancels c on c.m_start = m.m_start
  order by m.m_start asc;
end;
$$;
