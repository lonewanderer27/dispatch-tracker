-- pgTAP: the company billing details seed and the move off companies (T3C-B63). Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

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

select * from finish();
rollback;
