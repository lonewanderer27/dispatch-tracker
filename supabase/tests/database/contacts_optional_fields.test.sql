-- pgTAP: contacts optional last name and number, Messenger link and WhatsApp number (T3C-B34).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Fixture rows, inserted as the table owner (bypasses RLS). The whole file rolls back.
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');

-- Columns.
select col_is_null('public', 'contacts', 'last_name',      'last_name is optional');
select col_is_null('public', 'contacts', 'contact_no',     'contact_no is optional');
select col_is_null('public', 'contacts', 'messenger_link', 'messenger_link exists and is optional');
select col_is_null('public', 'contacts', 'whatsapp',      'whatsapp exists and is optional');

-- A contact with only a first name.
select lives_ok(
  $$insert into public.contacts (client_id, first_name) values ('c1000000-0000-0000-0000-000000000001', 'Solo')$$,
  'a contact can be saved with only a first name'
);

-- Blank (not NULL) values are still rejected.
select throws_ok(
  $$insert into public.contacts (client_id, first_name, last_name) values ('c1000000-0000-0000-0000-000000000001', 'Blank', '  ')$$,
  '23514',
  null,
  'a blank last_name is still rejected'
);

select throws_ok(
  $$insert into public.contacts (client_id, first_name, contact_no) values ('c1000000-0000-0000-0000-000000000001', 'Blank', '')$$,
  '23514',
  null,
  'a blank contact_no is still rejected'
);

-- first_name stays required.
select throws_ok(
  $$insert into public.contacts (client_id, last_name) values ('c1000000-0000-0000-0000-000000000001', 'NoFirst')$$,
  '23502',
  null,
  'first_name is still required'
);

-- The new columns store text.
insert into public.contacts (client_id, first_name, messenger_link, whatsapp)
values ('c1000000-0000-0000-0000-000000000001', 'Chatty', 'https://m.me/chatty', '+61 412 345 678');

select is(
  (select messenger_link || ' | ' || whatsapp from public.contacts where first_name = 'Chatty'),
  'https://m.me/chatty | +61 412 345 678',
  'messenger_link and whatsapp are stored'
);

-- A second contact with the same first name and no last name or number is a duplicate.
select throws_ok(
  $$insert into public.contacts (client_id, first_name) values ('c1000000-0000-0000-0000-000000000001', ' solo ')$$,
  '23505',
  null,
  'the unique index still blocks a duplicate that has no last name or number'
);

-- The same name with a different number is allowed.
select lives_ok(
  $$insert into public.contacts (client_id, first_name, contact_no) values ('c1000000-0000-0000-0000-000000000001', 'Solo', '0400 000 000')$$,
  'the same first name with a number is not a duplicate'
);

select * from finish();
rollback;
