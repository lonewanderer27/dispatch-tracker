-- pgTAP: get_cleaning_jobs returns the job's contact number, WhatsApp number and Messenger link
-- (T3C-F36). NULL when the job has no contact or the value is missing or blank.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Two jobs get a contact of their own, replacing the seeded one. Run as the table owner (bypasses RLS);
-- the whole file rolls back.
-- Job ...0001: a contact with all three, one value with spaces around it.
insert into public.contacts (id, client_id, first_name, last_name, contact_no, whatsapp, messenger_link)
select 'c2000000-0000-0000-0000-0000000000a1', client_id, 'Ada', 'Lovelace',
       '780-555-0100', ' +61 400 000 000 ', 'https://m.me/ada'
  from public.cleaning_jobs where id = 'e3000000-0000-0000-0000-000000000001';
update public.cleaning_jobs set contact_id = 'c2000000-0000-0000-0000-0000000000a1'
 where id = 'e3000000-0000-0000-0000-000000000001';

-- Job ...0002: a contact with only a number, no last name, and a blank Messenger link.
insert into public.contacts (id, client_id, first_name, last_name, contact_no, whatsapp, messenger_link)
select 'c2000000-0000-0000-0000-0000000000a2', client_id, 'Bob', null,
       '780-555-0101', null, '   '
  from public.cleaning_jobs where id = 'e3000000-0000-0000-0000-000000000002';
update public.cleaning_jobs set contact_id = 'c2000000-0000-0000-0000-0000000000a2'
 where id = 'e3000000-0000-0000-0000-000000000002';

select is(
  (select contact_no from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  '780-555-0100',
  'a job returns its contact number'
);

select is(
  (select whatsapp from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  '+61 400 000 000',
  'a job returns its contact WhatsApp number, trimmed'
);

select is(
  (select messenger_link from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  'https://m.me/ada',
  'a job returns its contact Messenger link'
);

select is(
  (select contact_no from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000002'),
  '780-555-0101',
  'a contact with only a number returns the number'
);

select is(
  (select whatsapp from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000002'),
  null::text,
  'a missing WhatsApp number returns null'
);

select is(
  (select messenger_link from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000002'),
  null::text,
  'a blank Messenger link returns null'
);

-- A job with no contact: clear the seeded one (the whole file rolls back).
update public.cleaning_jobs set contact_id = null
 where id = 'e3000000-0000-0000-0000-000000000003';

select is(
  (select count(*) from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000003'
      and contact_no is null and whatsapp is null and messenger_link is null),
  1::bigint,
  'a job with no contact returns null for all three'
);

select is(
  (select count(*) from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  1::bigint,
  'a job with a contact still appears once'
);

select * from finish();
rollback;
