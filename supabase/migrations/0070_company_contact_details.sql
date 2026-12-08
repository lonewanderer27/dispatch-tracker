-- 0070_company_contact_details: the email, contact number, messenger link and WhatsApp of a company
-- move from company_billing_details to companies (T3C-S65). company_billing_details keeps the address
-- and the billing fields only.
--
-- The values are copied first, then the columns are dropped. All four stay nullable in the database:
-- the rule that a company has an email is enforced by save_company (0072) and the Company form, not
-- here, because the rows that exist now may not have one yet.
alter table public.companies
  add column email text
    constraint companies_email_not_blank
    check (char_length(trim(email)) > 0),
  add column contact_no text
    constraint companies_contact_no_length
    check (char_length(trim(contact_no)) between 1 and 50),
  add column messenger_link text
    constraint companies_messenger_link_not_blank
    check (char_length(trim(messenger_link)) > 0),
  add column whatsapp text
    constraint companies_whatsapp_not_blank
    check (char_length(trim(whatsapp)) > 0);

update public.companies c
set email          = b.email,
    contact_no     = b.contact_no,
    messenger_link = b.messenger_link,
    whatsapp       = b.whatsapp
from public.company_billing_details b
where b.company_id = c.id;

-- Dropping a column drops its check constraint.
alter table public.company_billing_details
  drop column email,
  drop column contact_no,
  drop column messenger_link,
  drop column whatsapp;
