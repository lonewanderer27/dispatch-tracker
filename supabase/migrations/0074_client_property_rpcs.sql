-- 0074_client_property_rpcs: list, add, change and delete a client's properties (T3C-B66). The Edit
-- Client page and the Clients list call only these functions.
--
--   get_client_properties(p_client_ids)          the properties of those clients, with a one-line address
--   create_client_property(p_client_id, ...)     adds a property, returns its id
--   update_client_property(p_property_id, ...)   replaces a property's editable fields, returns its id
--   delete_client_property(p_property_id)        deletes a property no cleaning job uses
--
-- security invoker: every statement runs as the caller, so the RLS policies on properties also decide
-- who may read and write. The permission check runs first and gives a clear error. Errors are plain
-- English, with no ids:
--   42501 no permission; 22004 a required value is missing; 22023 an invalid value;
--   23503 a client, property or property type no longer exists, or the property has cleaning jobs.

-- validate_property_input: the checks create and update share. Raises on the first problem.
create or replace function public.validate_property_input(
  p_property_type_id uuid,
  p_address_line_1   text,
  p_city             text,
  p_province_state   text,
  p_postal_code      text,
  p_country_code     text,
  p_sqft             double precision default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if p_property_type_id is null then
    raise exception 'A property type is required' using errcode = '22004';
  end if;
  if not exists (select 1 from public.property_types pt where pt.id = p_property_type_id) then
    raise exception 'That property type no longer exists' using errcode = '23503';
  end if;
  if nullif(btrim(p_address_line_1), '') is null then
    raise exception 'Address line 1 is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_city), '') is null then
    raise exception 'City is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_province_state), '') is null then
    raise exception 'Province or state is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_postal_code), '') is null then
    raise exception 'Postal code is required' using errcode = '22004';
  end if;
  if p_country_code is null or upper(btrim(p_country_code)) !~ '^[A-Z]{2}$' then
    raise exception 'Use the 2 letter country code, for example CA' using errcode = '22023';
  end if;
  if p_sqft is not null and (p_sqft < 1 or p_sqft > 1000000) then
    raise exception 'Square feet must be from 1 to 1,000,000' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.validate_property_input(uuid, text, text, text, text, text, double precision)
  from public, anon;
grant execute on function public.validate_property_input(uuid, text, text, text, text, text, double precision)
  to authenticated;

-- get_client_properties(p_client_ids): the properties of the given clients, ordered by client, then
-- address line 1, then id. summary_address is the same text the Cleaning Jobs list shows. A null or
-- empty list of ids returns no rows.
create or replace function public.get_client_properties(p_client_ids uuid[])
returns table (
  id                   uuid,
  client_id            uuid,
  property_type_id     uuid,
  sqft                 double precision,
  address_line_1       text,
  address_line_2       text,
  city                 text,
  province_state       text,
  postal_code          text,
  country_code         text,
  parking_instructions text,
  summary_address      text
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.has_permission('properties', 'read') then
    raise exception 'You do not have permission to read properties' using errcode = '42501';
  end if;

  return query
  select p.id, p.client_id, p.property_type_id, p.sqft, p.address_line_1, p.address_line_2, p.city,
         p.province_state, p.postal_code, p.country_code, p.parking_instructions,
         public.get_complete_address_for_property_id(p.id)
    from public.properties p
   where p.client_id = any (coalesce(p_client_ids, '{}'::uuid[]))
   order by p.client_id, lower(p.address_line_1), p.id;
end;
$$;

revoke execute on function public.get_client_properties(uuid[]) from public, anon;
grant execute on function public.get_client_properties(uuid[]) to authenticated;

-- create_client_property: adds a property to a client. Returns the new property id.
create or replace function public.create_client_property(
  p_client_id            uuid,
  p_property_type_id     uuid,
  p_address_line_1       text,
  p_city                 text,
  p_province_state       text,
  p_postal_code          text,
  p_country_code         text,
  p_sqft                 double precision default null,
  p_address_line_2       text default null,
  p_parking_instructions text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.has_permission('properties', 'create') then
    raise exception 'You do not have permission to add properties' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clients c where c.id = p_client_id) then
    raise exception 'That client no longer exists' using errcode = '23503';
  end if;

  perform public.validate_property_input(
    p_property_type_id, p_address_line_1, p_city, p_province_state, p_postal_code, p_country_code, p_sqft
  );

  insert into public.properties (
    client_id, property_type_id, sqft, address_line_1, address_line_2, city, province_state,
    postal_code, country_code, parking_instructions
  )
  values (
    p_client_id, p_property_type_id, p_sqft, btrim(p_address_line_1), nullif(btrim(p_address_line_2), ''),
    btrim(p_city), btrim(p_province_state), btrim(p_postal_code), upper(btrim(p_country_code)),
    nullif(btrim(p_parking_instructions), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.create_client_property(
  uuid, uuid, text, text, text, text, text, double precision, text, text
) from public, anon;
grant execute on function public.create_client_property(
  uuid, uuid, text, text, text, text, text, double precision, text, text
) to authenticated;

-- update_client_property: replaces every editable field of a property. The client never changes.
-- Returns the property id.
create or replace function public.update_client_property(
  p_property_id          uuid,
  p_property_type_id     uuid,
  p_address_line_1       text,
  p_city                 text,
  p_province_state       text,
  p_postal_code          text,
  p_country_code         text,
  p_sqft                 double precision default null,
  p_address_line_2       text default null,
  p_parking_instructions text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('properties', 'update') then
    raise exception 'You do not have permission to change properties' using errcode = '42501';
  end if;

  perform public.validate_property_input(
    p_property_type_id, p_address_line_1, p_city, p_province_state, p_postal_code, p_country_code, p_sqft
  );

  update public.properties p
     set property_type_id     = p_property_type_id,
         sqft                 = p_sqft,
         address_line_1       = btrim(p_address_line_1),
         address_line_2       = nullif(btrim(p_address_line_2), ''),
         city                 = btrim(p_city),
         province_state       = btrim(p_province_state),
         postal_code          = btrim(p_postal_code),
         country_code         = upper(btrim(p_country_code)),
         parking_instructions = nullif(btrim(p_parking_instructions), '')
   where p.id = p_property_id;

  if not found then
    raise exception 'That property no longer exists' using errcode = '23503';
  end if;

  return p_property_id;
end;
$$;

revoke execute on function public.update_client_property(
  uuid, uuid, text, text, text, text, text, double precision, text, text
) from public, anon;
grant execute on function public.update_client_property(
  uuid, uuid, text, text, text, text, text, double precision, text, text
) to authenticated;

-- delete_client_property: deletes one property. A property a cleaning job uses is refused.
create or replace function public.delete_client_property(p_property_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_deleted integer;
begin
  if not public.has_permission('properties', 'delete') then
    raise exception 'You do not have permission to delete properties' using errcode = '42501';
  end if;

  -- Only the delete itself is guarded: 23503 is also the code of the not-found error below.
  begin
    delete from public.properties where id = p_property_id;
    get diagnostics v_deleted = row_count;
  exception when foreign_key_violation then
    raise exception 'This property has cleaning jobs, so it cannot be deleted' using errcode = '23503';
  end;

  if v_deleted = 0 then
    raise exception 'That property no longer exists' using errcode = '23503';
  end if;
end;
$$;

revoke execute on function public.delete_client_property(uuid) from public, anon;
grant execute on function public.delete_client_property(uuid) to authenticated;
