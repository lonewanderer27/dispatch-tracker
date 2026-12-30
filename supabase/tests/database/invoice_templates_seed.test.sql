-- pgTAP: invoice template seed (only The Tidy Team classic and Maids in Pink templates). Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

select is(
  (select count(*) from public.invoice_templates),
  2::bigint,
  'seed creates only The Tidy Team classic template and the Maids in Pink billed-to template'
);

select is(
  (select array_agg(id::text order by id) from public.invoice_templates),
  array[
    '21000000-0000-0000-0000-000000000001',
    '21000000-0000-0000-0000-000000000005'
  ],
  'seeded templates have fixed ids so a db reset does not invalidate open tabs or seeded invoices'
);

select is(
  (select count(*) from public.invoice_templates t
    where t.template ilike '<!doctype html>%' and t.template ilike '%</html>%' and t.template ilike '%<style>%'),
  2::bigint,
  'every seeded template is a full HTML page with its CSS inside'
);

select is(
  (select count(*) from public.companies c join public.company_billing_details b on b.company_id = c.id
    where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP')
      and b.invoice_email is not null and b.gst_percent is not null),
  3::bigint,
  'every seeded company has an invoice email and GST rate'
);

select is(
  (select count(*) from public.invoice_templates t
    where t.company_id = 'b0000000-0000-0000-0000-000000000001'
      and t.version = 1 and t.draft = false and t.locked = false),
  2::bigint,
  'every seeded template belongs to The Tidy Team, is version 1, approved and not locked'
);

select is(
  (select array_agg(distinct variant order by variant) from public.invoice_templates
    where company_id = 'b0000000-0000-0000-0000-000000000001' and not draft),
  array['classic'],
  'The Tidy Team only uses the classic variant'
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
     and company_billed_to_id is null
     and default_show_qty = true
     and default_show_hours = false
     and template like '%<title>{{invoice_title}}</title>%'
     and template like '%{{company_name}}%'
     and template like '%{{company_billing_name}}%'
     and template like '%{{#lines}}%{{description}}%{{quantity}}%{{hours}}%{{unit_price}}%{{amount}}%{{/lines}}%'),
  1::bigint,
  'The Tidy Team general template is titled by the invoice number (or "Invoice #"), defaults to Qty only, uses {{company_name}} and {{company_billing_name}}, and has a table of its lines'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and company_billed_to_id is null
     and template like '%{{#notes}}%' and template like '%{{#voided}}%' and template not ilike '%paid%'
     and template like '%{{^notes}}%It was great doing business with you!%'
     and template like '%Business No.: 750172363%' and template like '%License No.: 750172363-RT0001%'),
  1::bigint,
  'The Tidy Team general template has the notes and void sections, the default note and no paid section'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and company_billed_to_id is null
     and template like '%{{#terms_and_conditions}}%'
     and template like '%class="terms_and_conditions"%'
     and template like '%Terms and Conditions%'
     and template like '%Please make the payment by the due date.%'),
  1::bigint,
  'The Tidy Team general template has the Terms and Conditions block with its default text'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and company_billed_to_id = 'b0000000-0000-0000-0000-000000000003'
     and variant = 'classic' and not draft
     and default_show_qty = false
     and default_show_hours = true
     and template like '%<title>{{invoice_title}}</title>%'
     and template like '%{{company_name}}%'
     and template not like '%{{company_billing_name}}%'
     and template like '%{{#lines}}%{{service_date}}%{{customer_name}}%{{service_address}}%{{quantity}}%{{hours}}%{{unit_price}}%{{amount}}%{{/lines}}%'
     and template like '%{{total_hours}}%'
     and template like '%{{#tip}}%{{tip}}%{{/tip}}%'
     and template like '%{{#notes}}%' and template like '%{{#voided}}%' and template not ilike '%paid%'
     and template like '%{{#terms_and_conditions}}%'
     and template like '%class="terms_and_conditions"%'
     and template like '%Payment Terms%'),
  1::bigint,
  'The Tidy Team has an approved classic template for billing Maids in Pink defaulting to Hours only with MIP columns, tip and total hours'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template ~ '<script|<link|@import'),
  0::bigint,
  'no Tidy Team template loads a script, a stylesheet or an import'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, variant, version, draft, template) values ('b0000000-0000-0000-0000-000000000001', 'classic', 1, false, '<p>Duplicate</p>')$$,
  '23505',
  null,
  'a second classic version 1 for The Tidy Team is rejected'
);

select is(
  (select count(*) from public.invoice_templates t
    where t.company_billed_to_id is null
      and t.template like '%{{#has_logo}}%<img class="logo" src="{{assets_url}}/logo.png"%{{/has_logo}}%'),
  1::bigint,
  'The Tidy Team general template wraps its company logo image in {{#has_logo}}'
);

select is(
  (select array_agg(name order by name) from storage.objects
    where bucket_id = 'invoice-assets'
      and name in (
        'b0000000-0000-0000-0000-000000000001/Figtree-Variable.woff2',
        'b0000000-0000-0000-0000-000000000001/logo.png',
        'b0000000-0000-0000-0000-000000000003/logo.png'
      )),
  array[
    'b0000000-0000-0000-0000-000000000001/Figtree-Variable.woff2',
    'b0000000-0000-0000-0000-000000000001/logo.png',
    'b0000000-0000-0000-0000-000000000003/logo.png'
  ],
  'db reset seeds The Tidy Team logo and font and Maids in Pink logo into invoice-assets'
);

select is(
  (select count(*) from storage.objects
    where bucket_id = 'invoice-assets'
      and name like 'b0000000-0000-0000-0000-000000000004/%'),
  0::bigint,
  'Diamond MIP has no seeded icon file in invoice-assets'
);

select * from finish();
rollback;
