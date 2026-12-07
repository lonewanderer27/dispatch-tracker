-- pgTAP: invoice template seed (T3C-S32). Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')),
  4::bigint,
  'seed creates one invoice template per company'
);

select is(
  (select count(distinct t.company_id) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')),
  4::bigint,
  'every seeded template belongs to a different company'
);

select is(
  (select count(*) from public.companies c where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and not exists (select 1 from public.invoice_templates t where t.company_id = c.id)),
  0::bigint,
  'every company has a template'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id
    where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')
      and t.template ilike '<!doctype html>%' and t.template ilike '%</html>%' and t.template ilike '%<style>%'),
  4::bigint,
  'every seeded template is a full HTML page with its CSS inside'
);

select is(
  (select count(*) from public.companies c join public.company_billing_details b on b.company_id = c.id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and b.invoice_email is not null and b.gst_percent is not null),
  4::bigint,
  'every seeded company has an invoice email and GST rate'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and t.version = 1 and t.draft = false),
  4::bigint,
  'every seeded template is version 1 and not a draft'
);

select * from finish();
rollback;
