-- 0072_save_company: create or edit a company, its contact details, its billing details and its
-- subcontractors in one call (T3C-S65). The Create and Edit Company pages call only this function.
--
-- Required: a name and an email (the company), and every required billing field (checked by
-- save_company_billing_details, 0071). Optional: contact number, messenger link, WhatsApp, address
-- line 2.
--
-- A plpgsql function runs as one transaction: if any step fails (a required field, a rule, a
-- permission, a missing company), the company row, the billing row and the subcontractor links are all
-- left as they were. The steps are: the company row (insert when p_company_id is null, else update),
-- then save_company_billing_details, then assign_subcontractor_company (0067) when p_subcontractor_ids
-- is given. A null p_subcontractor_ids leaves the subcontractors alone.
--
-- security invoker: every statement runs as the caller, so RLS decides who may write. The permission
-- checks run first and give a clear error. Returns the company id.
create or replace function public.save_company(
  p_company_id           uuid default null,
  p_name                 text default null,
  p_color_motif          text default null,
  p_works_for_company_id uuid default null,
  p_email                text default null,
  p_contact_no           text default null,
  p_messenger_link       text default null,
  p_whatsapp             text default null,
  p_invoice_email        text default null,
  p_gst_percent          numeric default null,
  p_address_line_1       text default null,
  p_address_line_2       text default null,
  p_city                 text default null,
  p_province_state       text default null,
  p_postal_code          text default null,
  p_country_code         text default null,
  p_subcontractor_ids    uuid[] default null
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

  if p_company_id is null then
    if not public.has_permission('companies', 'create') then
      raise exception 'You do not have permission to add companies' using errcode = '42501';
    end if;

    insert into public.companies (name, color_motif, works_for_company_id, email, contact_no, messenger_link, whatsapp)
    values (btrim(p_name), p_color_motif, p_works_for_company_id, btrim(p_email),
            nullif(btrim(p_contact_no), ''), nullif(btrim(p_messenger_link), ''), nullif(btrim(p_whatsapp), ''))
    returning id into v_company_id;
  else
    if not public.has_permission('companies', 'update') then
      raise exception 'You do not have permission to change companies' using errcode = '42501';
    end if;

    update public.companies
       set name                 = btrim(p_name),
           color_motif          = p_color_motif,
           works_for_company_id = p_works_for_company_id,
           email                = btrim(p_email),
           contact_no           = nullif(btrim(p_contact_no), ''),
           messenger_link       = nullif(btrim(p_messenger_link), ''),
           whatsapp             = nullif(btrim(p_whatsapp), '')
     where id = p_company_id;

    if not found then
      raise exception 'That company no longer exists' using errcode = '23503';
    end if;
    v_company_id := p_company_id;
  end if;

  perform public.save_company_billing_details(
    v_company_id,
    p_invoice_email, p_gst_percent,
    p_address_line_1, p_address_line_2, p_city, p_province_state, p_postal_code, p_country_code
  );

  if p_subcontractor_ids is not null then
    perform public.assign_subcontractor_company(v_company_id, p_subcontractor_ids);
  end if;

  return v_company_id;
end;
$$;

revoke execute on function public.save_company(
  uuid, text, text, uuid, text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[]
) from public, anon;
grant execute on function public.save_company(
  uuid, text, text, uuid, text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[]
) to authenticated;
