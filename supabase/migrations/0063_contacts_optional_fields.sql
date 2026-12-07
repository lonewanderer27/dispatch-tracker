-- 0063_contacts_optional_fields (T3C-B34): last name and contact number become optional, and a contact
-- gets a Messenger link and a WhatsApp number.
--
-- The existing checks on last_name and contact_no ("not blank") stay: a NULL passes them, a blank string
-- is still rejected. first_name stays required.

alter table public.contacts
  alter column last_name  drop not null,
  alter column contact_no drop not null,
  add column messenger_link text,
  add column whatsapp      text;

-- A contact is unique within its client: same first name, last name and number, ignoring case and
-- surrounding spaces. A missing last name or number counts as empty, so two contacts that both lack
-- them still collide (a plain NULL would never collide in a unique index).
drop index public.contacts_client_person_key;

create unique index contacts_client_person_key
  on public.contacts (
    client_id,
    lower(btrim(first_name)),
    coalesce(lower(btrim(last_name)), ''),
    coalesce(btrim(contact_no), '')
  );
