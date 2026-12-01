-- 0046_create_cleaning_job_new_contact_property: let an existing client get a new contact and a new
-- property in the same call (T3C-F46 added the New contact and New property options; T3C-F48 saves
-- them). Replaces the function from 0045; the signature and grants stay the same.

-- create_cleaning_job(p_payload): creates one cleaning job and returns its id.
--
-- p_payload is a jsonb object:
--   schedule, company_id, cleaning_type_ids[], est_hours, rate, notes (may be null),
--   cleaner_ids[] (may be empty or missing),
--   client   {id}  | {name}
--   contact  {id}  | {first_name, last_name, contact_no}
--   property {id}  | {property_type_id, sqft, address_line_1, address_line_2, city,
--                      province_state, postal_code, country_code, parking_instructions}
--
-- Each of client, contact and property is either an existing row (id) or a new one.
-- - An existing client must belong to company_id.
-- - An existing contact or property must belong to the client (23503 otherwise).
-- - A new client is created under company_id. A new contact or property is created under the client
--   (new or existing), so one call can add all three.
--
-- A plpgsql function runs as one transaction, so if any step fails nothing is saved, not even a new
-- client.
-- security invoker: every insert runs as the caller, so the RLS policies on clients, contacts,
-- properties, cleaning_jobs and the two child tables decide who may create. A User gets 42501.
-- Errors: 22023 for missing or invalid input, 23503 for an id that does not exist or does not match
-- (including a cleaner who does not work for company_id), 42501 when the caller may not create.
create or replace function public.create_cleaning_job(p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_client      jsonb := p_payload -> 'client';
  v_contact     jsonb := p_payload -> 'contact';
  v_property    jsonb := p_payload -> 'property';
  v_company_id  uuid := nullif(p_payload ->> 'company_id', '')::uuid;
  v_schedule    timestamptz := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_est_hours   integer := (p_payload ->> 'est_hours')::integer;
  v_rate        numeric := (p_payload ->> 'rate')::numeric;
  v_type_ids    uuid[];
  v_cleaner_ids uuid[];
  v_client_id   uuid;
  v_contact_id  uuid;
  v_property_id uuid;
  v_job_id      uuid;
begin
  select coalesce(array_agg(distinct t.id::uuid), '{}'::uuid[])
    into v_type_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaning_type_ids', '[]'::jsonb)) as t(id);

  select coalesce(array_agg(distinct c.id::uuid), '{}'::uuid[])
    into v_cleaner_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaner_ids', '[]'::jsonb)) as c(id);

  if v_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;
  if v_company_id is null
     or not exists (select 1 from public.companies where id = v_company_id) then
    raise exception 'Company % does not exist', v_company_id using errcode = '23503';
  end if;
  if v_est_hours is null or v_est_hours <= 0 then
    raise exception 'Estimated hours must be at least 1' using errcode = '22023';
  end if;
  if v_rate is null or v_rate < 0 then
    raise exception 'The rate must be 0 or more' using errcode = '22023';
  end if;
  if cardinality(v_type_ids) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  -- Every cleaner must work for the chosen company (company_cleaners). An unknown id fails too.
  if exists (
    select 1
    from unnest(v_cleaner_ids) as u(cleaner_id)
    where not exists (
      select 1
      from public.company_cleaners cc
      where cc.company_id = v_company_id and cc.cleaner_id = u.cleaner_id
    )
  ) then
    raise exception 'Every cleaner must work for the chosen company' using errcode = '23503';
  end if;

  -- Client: an existing one of this company, or a new one.
  if nullif(v_client ->> 'id', '') is not null then
    v_client_id := (v_client ->> 'id')::uuid;
    if not exists (
      select 1 from public.clients where id = v_client_id and company_id = v_company_id
    ) then
      raise exception 'Client % does not belong to company %', v_client_id, v_company_id
        using errcode = '23503';
    end if;
  else
    if nullif(trim(v_client ->> 'name'), '') is null then
      raise exception 'The client name is required' using errcode = '22023';
    end if;
    insert into public.clients (company_id, name)
    values (v_company_id, trim(v_client ->> 'name'))
    returning id into v_client_id;
  end if;

  -- Contact: an existing contact of this client, or a new one under it.
  if nullif(v_contact ->> 'id', '') is not null then
    v_contact_id := (v_contact ->> 'id')::uuid;
    if not exists (
      select 1 from public.contacts where id = v_contact_id and client_id = v_client_id
    ) then
      raise exception 'Contact % does not belong to client %', v_contact_id, v_client_id
        using errcode = '23503';
    end if;
  else
    if nullif(trim(v_contact ->> 'first_name'), '') is null
       or nullif(trim(v_contact ->> 'last_name'), '') is null
       or nullif(trim(v_contact ->> 'contact_no'), '') is null then
      raise exception 'The contact name and number are required' using errcode = '22023';
    end if;
    insert into public.contacts (client_id, first_name, last_name, contact_no)
    values (
      v_client_id,
      trim(v_contact ->> 'first_name'),
      trim(v_contact ->> 'last_name'),
      trim(v_contact ->> 'contact_no')
    )
    returning id into v_contact_id;
  end if;

  -- Property: an existing property of this client, or a new one under it.
  if nullif(v_property ->> 'id', '') is not null then
    v_property_id := (v_property ->> 'id')::uuid;
    if not exists (
      select 1 from public.properties where id = v_property_id and client_id = v_client_id
    ) then
      raise exception 'Property % does not belong to client %', v_property_id, v_client_id
        using errcode = '23503';
    end if;
  else
    if nullif(trim(v_property ->> 'address_line_1'), '') is null
       or nullif(trim(v_property ->> 'city'), '') is null
       or nullif(trim(v_property ->> 'province_state'), '') is null
       or nullif(trim(v_property ->> 'postal_code'), '') is null
       or upper(trim(coalesce(v_property ->> 'country_code', ''))) !~ '^[A-Z]{2}$' then
      raise exception 'The property address and a two-letter country code are required'
        using errcode = '22023';
    end if;
    insert into public.properties (
      client_id, property_type_id, sqft, address_line_1, address_line_2, city,
      province_state, postal_code, country_code, parking_instructions
    )
    values (
      v_client_id,
      (v_property ->> 'property_type_id')::uuid,
      (v_property ->> 'sqft')::double precision,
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
    schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, description
  )
  values (
    v_schedule,
    v_client_id,
    v_property_id,
    v_contact_id,
    v_est_hours,
    greatest(1, cardinality(v_cleaner_ids)),
    v_rate,
    nullif(trim(p_payload ->> 'notes'), '')
  )
  returning id into v_job_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_job_id, type_id from unnest(v_type_ids) as type_id;

  insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id)
  select v_job_id, cleaner_id from unnest(v_cleaner_ids) as cleaner_id;

  return v_job_id;
end;
$$;

revoke execute on function public.create_cleaning_job(jsonb) from public, anon;
grant  execute on function public.create_cleaning_job(jsonb) to authenticated;
