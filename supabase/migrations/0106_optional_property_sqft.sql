-- 0106_optional_property_sqft: make square feet (sqft) optional when creating a property via
-- create_cleaning_job, matching create_client_property and update_client_property.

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
  v_est_hours         numeric;
  v_rate              numeric;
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
  v_est_hours := nullif(p_payload ->> 'est_hours', '')::numeric;
  v_rate := nullif(p_payload ->> 'rate', '')::numeric;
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
    schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, description, pets
  )
  values (
    v_schedule,
    v_client_id,
    v_property_id,
    v_contact_id,
    v_est_hours::integer,
    greatest(1, cardinality(v_cleaner_ids)),
    v_rate,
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

revoke execute on function public.create_cleaning_job(jsonb) from public, anon;
grant  execute on function public.create_cleaning_job(jsonb) to authenticated;
