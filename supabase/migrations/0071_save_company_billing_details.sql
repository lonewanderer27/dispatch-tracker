-- 0071_save_company_billing_details: set the address and billing details of one company (T3C-S65).
-- save_company (0072) calls this, so a company and its billing details are saved in one transaction.
--
-- Required: invoice email, GST percent, address line 1, city, province or state, postal code and
-- country code. Optional: address line 2. The table allows null in every column (the trigger in 0068
-- creates the rows empty), so the required rule is enforced here and in the Company form.
--
-- Every column is set: a parameter left out (null) clears its column. Blank text is stored as null
-- for the optional address line 2; required text is trimmed.
-- security invoker: RLS on company_billing_details decides who may write. The permission check runs
-- first. Errors: 42501 no permission; 22004 a required field or the company is missing; 23503 the
-- company has no billing row.
create or replace function public.save_company_billing_details(
  p_company_id     uuid,
  p_invoice_email  text default null,
  p_gst_percent    numeric default null,
  p_address_line_1 text default null,
  p_address_line_2 text default null,
  p_city           text default null,
  p_province_state text default null,
  p_postal_code    text default null,
  p_country_code   text default null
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
     set invoice_email  = btrim(p_invoice_email),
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
  uuid, text, numeric, text, text, text, text, text, text
) from public, anon;
grant execute on function public.save_company_billing_details(
  uuid, text, numeric, text, text, text, text, text, text
) to authenticated;
