-- Local development seed: company billing details and contact details. NEVER run against a hosted project.
-- Needs 02_companies.sql: inserting a company creates its empty billing row (0068), so this file fills
-- rows that already exist. Safe to run more than once: a re-run resets every column to these values.
-- Invoice emails and GST rates are INVENTED for local development (T3C-S32), not Finance's values. The emails use
-- the reserved .example domain so they cannot reach a real inbox. Replace them when Finance supplies the real ones.
-- Addresses, emails, phone numbers and links are invented placeholders (T3C-P64); numbers use the 555-01xx range.
-- whatsapp is a phone number in E.164 form, messenger_link is a URL; the schema does not check either.
-- The address and billing fields are company_billing_details; the email, contact number, messenger link
-- and WhatsApp are on companies (0070).
-- The four companies cover the optional paths: The Tidy Team is fully filled, Total Home Care has an address
-- and email, Maids in Pink has contact methods only, and Diamond MIP has none of them.
insert into public.company_billing_details (
  company_id, invoice_email, gst_percent,
  address_line_1, address_line_2, city, province_state, postal_code, country_code
) values
  ('b0000000-0000-0000-0000-000000000001', 'accounts@tidyteam.example', 10,
   '100 Sample Avenue NW', 'Suite 200', 'Edmonton', 'AB', 'T5J 0A1', 'CA'),
  ('b0000000-0000-0000-0000-000000000002', 'accounts@totalhomecare.example', 10,
   '25 Example Street', null, 'Calgary', 'AB', 'T2P 0B2', 'CA'),
  ('b0000000-0000-0000-0000-000000000003', 'accounts@maidsinpink.example', 10,
   null, null, null, null, null, null),
  ('b0000000-0000-0000-0000-000000000004', 'accounts@diamondmip.example', 10,
   null, null, null, null, null, null)
on conflict (company_id) do update
  set invoice_email = excluded.invoice_email,
      gst_percent = excluded.gst_percent,
      address_line_1 = excluded.address_line_1,
      address_line_2 = excluded.address_line_2,
      city = excluded.city,
      province_state = excluded.province_state,
      postal_code = excluded.postal_code,
      country_code = excluded.country_code;

update public.companies c
set email          = v.email,
    contact_no     = v.contact_no,
    messenger_link = v.messenger_link,
    whatsapp       = v.whatsapp
from (values
  ('b0000000-0000-0000-0000-000000000001'::uuid, 'hello@tidyteam.example'::text,
   '+1 780 555 0201'::text, 'https://m.me/tidyteam-demo'::text, '+17805550201'::text),
  ('b0000000-0000-0000-0000-000000000002'::uuid, 'hello@totalhomecare.example'::text,
   '+1 403 555 0202'::text, null::text, null::text),
  ('b0000000-0000-0000-0000-000000000003'::uuid, null::text,
   '+1 780 555 0203'::text, 'https://m.me/maidsinpink-demo'::text, '+17805550203'::text),
  ('b0000000-0000-0000-0000-000000000004'::uuid, null::text,
   null::text, null::text, null::text)
) as v(id, email, contact_no, messenger_link, whatsapp)
where c.id = v.id;
