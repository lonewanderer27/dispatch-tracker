-- 0068_company_billing_details: how a company is billed and reached (T3C-B63).

-- One row per company. Every column is optional: not every company is billed. A trigger below creates
-- an empty row for every new company, and this file backfills the existing ones, so code never has to
-- handle a missing row. invoice_email and gst_percent are copied here from companies by 0069.
create table public.company_billing_details (
  company_id     uuid primary key references public.companies (id) on delete cascade,
  invoice_email  text
    constraint company_billing_details_invoice_email_not_blank
    check (char_length(trim(invoice_email)) > 0),
  gst_percent    numeric(5, 2)
    constraint company_billing_details_gst_percent_range
    check (gst_percent between 0 and 100),
  address_line_1 text
    constraint company_billing_details_address_line_1_not_blank
    check (char_length(trim(address_line_1)) > 0),
  address_line_2 text,
  city           text
    constraint company_billing_details_city_not_blank
    check (char_length(trim(city)) > 0),
  province_state text
    constraint company_billing_details_province_state_not_blank
    check (char_length(trim(province_state)) > 0),
  postal_code    text
    constraint company_billing_details_postal_code_not_blank
    check (char_length(trim(postal_code)) > 0),
  country_code   text
    constraint company_billing_details_country_code_format
    check (country_code ~ '^[A-Z]{2}$'),
  -- The general contact email. invoice_email is where payment is sent.
  email          text
    constraint company_billing_details_email_not_blank
    check (char_length(trim(email)) > 0),
  contact_no     text
    constraint company_billing_details_contact_no_length
    check (char_length(trim(contact_no)) between 1 and 50),
  messenger_link text
    constraint company_billing_details_messenger_link_not_blank
    check (char_length(trim(messenger_link)) > 0),
  whatsapp       text
    constraint company_billing_details_whatsapp_not_blank
    check (char_length(trim(whatsapp)) > 0)
);

-- Every new company gets an empty billing row. security definer so it works for whoever inserts the
-- company; nothing is read from the caller.
create function public.companies_create_billing_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.company_billing_details (company_id)
  values (new.id)
  on conflict do nothing;
  return new;
end;
$$;

create trigger companies_create_billing_details
  after insert on public.companies
  for each row execute function public.companies_create_billing_details();

-- The companies that already exist.
insert into public.company_billing_details (company_id)
select id from public.companies
on conflict do nothing;


-- RLS on, deny by default. Anon gets nothing; authenticated gets what is granted below.
alter table public.company_billing_details enable row level security;

revoke all on public.company_billing_details from anon, authenticated;
grant select, insert, update, delete on public.company_billing_details to authenticated;

-- Access comes from app_permissions: one policy per action.
create policy company_billing_details_select
  on public.company_billing_details for select to authenticated
  using ((select public.has_permission('company_billing_details', 'read')));

create policy company_billing_details_insert
  on public.company_billing_details for insert to authenticated
  with check ((select public.has_permission('company_billing_details', 'create')));

create policy company_billing_details_update
  on public.company_billing_details for update to authenticated
  using ((select public.has_permission('company_billing_details', 'update')))
  with check ((select public.has_permission('company_billing_details', 'update')));

create policy company_billing_details_delete
  on public.company_billing_details for delete to authenticated
  using ((select public.has_permission('company_billing_details', 'delete')));

-- Permission matrix for this table: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'company_billing_details', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'company_billing_details', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'company_billing_details', true, true,  true,  true);
