-- pgTAP: the company billing details and contact details seed (T3C-B63, T3C-P64, T3C-S65). Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select hasnt_column('public', 'companies', 'invoice_email', 'companies no longer has invoice_email');
select hasnt_column('public', 'companies', 'gst_percent', 'companies no longer has gst_percent');

select is(
  (select count(*) from public.companies c
    where not exists (select 1 from public.company_billing_details b where b.company_id = c.id)),
  0::bigint,
  'every company has a billing row'
);

select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')
      and b.invoice_email is not null and b.gst_percent is not null),
  4::bigint,
  'every seeded company has an invoice email and GST rate'
);

-- The Tidy Team: the address and billing rows and every contact detail are filled.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'The Tidy Team'
      and b.address_line_1 is not null and b.address_line_2 is not null and b.city is not null
      and b.province_state is not null and b.postal_code is not null and b.country_code is not null
      and c.email is not null and c.contact_no is not null and c.messenger_link is not null
      and c.whatsapp is not null),
  1::bigint,
  'The Tidy Team has every billing and contact detail filled'
);

-- Total Home Care: an address and an email only.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'Total Home Care'
      and b.address_line_1 is not null and b.city is not null and b.country_code is not null
      and c.email is not null and c.contact_no is not null
      and b.address_line_2 is null and c.messenger_link is null and c.whatsapp is null),
  1::bigint,
  'Total Home Care has an address and email only'
);

-- Maids in Pink: contact methods only.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'Maids in Pink'
      and c.contact_no is not null and c.messenger_link is not null and c.whatsapp is not null
      and b.address_line_1 is null and b.city is null and b.country_code is null and c.email is null),
  1::bigint,
  'Maids in Pink has contact methods only'
);

-- Diamond MIP: no address or contact details.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'Diamond MIP'
      and b.address_line_1 is null and b.address_line_2 is null and b.city is null
      and b.province_state is null and b.postal_code is null and b.country_code is null
      and c.email is null and c.contact_no is null and c.messenger_link is null and c.whatsapp is null),
  1::bigint,
  'Diamond MIP has no address or contact details'
);

select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where b.gst_percent = 10
      and ((c.name = 'The Tidy Team' and b.invoice_email = 'accounts@tidyteam.example')
        or (c.name = 'Total Home Care' and b.invoice_email = 'accounts@totalhomecare.example')
        or (c.name = 'Maids in Pink' and b.invoice_email = 'accounts@maidsinpink.example')
        or (c.name = 'Diamond MIP' and b.invoice_email = 'accounts@diamondmip.example'))),
  4::bigint,
  'the invoice email and GST rate are unchanged'
);

select * from finish();
rollback;
