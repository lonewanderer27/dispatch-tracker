-- 0090_company_billing_details_name: add optional billing name to company_billing_details and
-- expose it on save_company_billing_details and save_company.

alter table public.company_billing_details
  add column name text
    constraint company_billing_details_name_not_blank
    check (char_length(trim(name)) > 0);

drop function if exists public.save_company_billing_details(
  uuid, text, numeric, text, text, text, text, text, text
);

create function public.save_company_billing_details(
  p_company_id     uuid,
  p_invoice_email  text default null,
  p_gst_percent    numeric default null,
  p_address_line_1 text default null,
  p_address_line_2 text default null,
  p_city           text default null,
  p_province_state text default null,
  p_postal_code    text default null,
  p_country_code   text default null,
  p_name           text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('company_billing_details', 'update') then
    raise exception 'You do not have permission to change billing details' using errcode = '42501';
  end if;

  if p_company_id is null then
    raise exception 'A company is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_invoice_email), '') is null then
    raise exception 'An invoice email is required' using errcode = '22004';
  end if;
  if p_gst_percent is null then
    raise exception 'A GST percent is required' using errcode = '22004';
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
  if nullif(btrim(p_country_code), '') is null then
    raise exception 'Country code is required' using errcode = '22004';
  end if;

  update public.company_billing_details
     set name           = nullif(btrim(p_name), ''),
         invoice_email  = btrim(p_invoice_email),
         gst_percent    = p_gst_percent,
         address_line_1 = btrim(p_address_line_1),
         address_line_2 = nullif(btrim(p_address_line_2), ''),
         city           = btrim(p_city),
         province_state = btrim(p_province_state),
         postal_code    = btrim(p_postal_code),
         country_code   = btrim(p_country_code)
   where company_id = p_company_id;

  if not found then
    raise exception 'That company has no billing details row' using errcode = '23503';
  end if;
end;
$$;

revoke execute on function public.save_company_billing_details(
  uuid, text, numeric, text, text, text, text, text, text, text
) from public, anon;
grant execute on function public.save_company_billing_details(
  uuid, text, numeric, text, text, text, text, text, text, text
) to authenticated;

drop function if exists public.save_company(
  uuid, text, text, uuid[], text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[]
);

create function public.save_company(
  p_company_id              uuid default null,
  p_name                    text default null,
  p_color_motif             text default 'default',
  p_works_for_company_ids   uuid[] default null,
  p_email                   text default null,
  p_contact_no              text default null,
  p_messenger_link          text default null,
  p_whatsapp                text default null,
  p_invoice_email           text default null,
  p_gst_percent             numeric default null,
  p_address_line_1          text default null,
  p_address_line_2          text default null,
  p_city                    text default null,
  p_province_state          text default null,
  p_postal_code             text default null,
  p_country_code            text default null,
  p_subcontractor_ids       uuid[] default null,
  p_billing_name            text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_company_id uuid;
begin
  if nullif(btrim(p_name), '') is null then
    raise exception 'A name is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_email), '') is null then
    raise exception 'An email is required' using errcode = '22004';
  end if;
  if coalesce(cardinality(p_works_for_company_ids), 0) > 0
     and coalesce(cardinality(p_subcontractor_ids), 0) > 0 then
    raise exception 'A company cannot both work for another company and have subcontractors'
      using errcode = '23514';
  end if;

  if p_company_id is null then
    if not public.has_permission('companies', 'create') then
      raise exception 'You do not have permission to add companies' using errcode = '42501';
    end if;

    insert into public.companies (name, color_motif, email, contact_no, messenger_link, whatsapp)
    values (btrim(p_name), p_color_motif, btrim(p_email),
            nullif(btrim(p_contact_no), ''), nullif(btrim(p_messenger_link), ''), nullif(btrim(p_whatsapp), ''))
    returning id into v_company_id;
  else
    if not public.has_permission('companies', 'update') then
      raise exception 'You do not have permission to change companies' using errcode = '42501';
    end if;

    update public.companies
       set name           = btrim(p_name),
           color_motif    = p_color_motif,
           email          = btrim(p_email),
           contact_no     = nullif(btrim(p_contact_no), ''),
           messenger_link = nullif(btrim(p_messenger_link), ''),
           whatsapp       = nullif(btrim(p_whatsapp), '')
     where id = p_company_id;

    if not found then
      raise exception 'That company no longer exists' using errcode = '23503';
    end if;
    v_company_id := p_company_id;
  end if;

  perform public.save_company_billing_details(
    v_company_id,
    p_invoice_email, p_gst_percent,
    p_address_line_1, p_address_line_2, p_city, p_province_state, p_postal_code, p_country_code,
    p_billing_name
  );

  -- Clear empty arrays first so switching roles (parent <-> subcontractor) in one call succeeds.
  if p_works_for_company_ids is not null and cardinality(p_works_for_company_ids) = 0 then
    perform public.assign_works_for_companies(v_company_id, p_works_for_company_ids);
  end if;
  if p_subcontractor_ids is not null and cardinality(p_subcontractor_ids) = 0 then
    perform public.assign_subcontractor_company(v_company_id, p_subcontractor_ids);
  end if;
  if p_works_for_company_ids is not null and cardinality(p_works_for_company_ids) > 0 then
    perform public.assign_works_for_companies(v_company_id, p_works_for_company_ids);
  end if;
  if p_subcontractor_ids is not null and cardinality(p_subcontractor_ids) > 0 then
    perform public.assign_subcontractor_company(v_company_id, p_subcontractor_ids);
  end if;

  return v_company_id;
end;
$$;

revoke execute on function public.save_company(
  uuid, text, text, uuid[], text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[], text
) from public, anon;
grant execute on function public.save_company(
  uuid, text, text, uuid[], text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[], text
) to authenticated;
