-- pgTAP: invoice template seed (T3C-S32, four Tidy Team styles since T3C-F79). Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')),
  7::bigint,
  'seed creates four templates for The Tidy Team and one for each other company'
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
  7::bigint,
  'every seeded template is a full HTML page with its CSS inside'
);

select is(
  (select count(*) from public.companies c join public.company_billing_details b on b.company_id = c.id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and b.invoice_email is not null and b.gst_percent is not null),
  4::bigint,
  'every seeded company has an invoice email and GST rate'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and t.version = 1 and t.draft = false and t.locked = false),
  7::bigint,
  'every seeded template is version 1, approved and not locked'
);

select is(
  (select array_agg(variant order by variant) from (
     select distinct on (variant) variant from public.invoice_templates
      where company_id = 'b0000000-0000-0000-0000-000000000001' and not draft
      order by variant, version desc) current),
  array['bold-header', 'classic', 'modern', 'two-tone'],
  'The Tidy Team has one current template for each of the four styles'
);

select is(
  (select count(*) from public.invoice_templates where company_id <> 'b0000000-0000-0000-0000-000000000001' and company_id in (select id from public.companies where name in ('Total Home Care', 'Maids in Pink', 'Diamond MIP')) and variant <> 'classic'),
  0::bigint,
  'the other companies keep their one classic template'
);

select is(
  (select count(*) from public.invoice_templates where variant = 'default'),
  0::bigint,
  'no template has a variant named default'
);

select is(
  (select count(*) from public.invoice_templates where template ~ '\{\{\{|\{\{&'),
  0::bigint,
  'no template prints a value unescaped ({{{ }}} or {{& }})'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template like '%<title>{{invoice_title}}</title>%'
     and template like '%{{#lines}}%{{description}}%{{quantity}}%{{unit_price}}%{{amount}}%{{/lines}}%'),
  4::bigint,
  'every Tidy Team template is titled by the invoice number (or "Invoice #") and has a table of its lines'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template like '%{{#notes}}%' and template like '%{{#voided}}%' and template not ilike '%paid%'
     and template like '%{{^notes}}%It was great doing business with you!%'
     and template like '%Business No.: 750172363%' and template like '%License No.: 750172363-RT0001%'),
  4::bigint,
  'every Tidy Team template has the notes and void sections, the default note and no paid section'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template like '%{{#terms_and_conditions}}%'
     and template like '%class="terms_and_conditions"%'
     and template like '%Terms and Conditions%'
     and template like '%Please make the payment by the due date.%'),
  4::bigint,
  'every Tidy Team template has the Terms and Conditions block with its default text'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template ~ '<script|<link|@import'),
  0::bigint,
  'no Tidy Team template loads a script, a stylesheet or an import'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, variant, version, draft, template) values ('b0000000-0000-0000-0000-000000000001', 'modern', 1, false, '<p>Duplicate</p>')$$,
  '23505',
  null,
  'a second modern version 1 for The Tidy Team is rejected'
);

select * from finish();
rollback;
