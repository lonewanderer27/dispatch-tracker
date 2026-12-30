-- pgTAP: invoice seed (T3C-B73). Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

select is(
  (select count(*) from public.invoices where invoice_number like 'TT-%' and issued_by_company_id = 'b0000000-0000-0000-0000-000000000001'),
  4::bigint,
  'seed creates four invoices issued by The Tidy Team'
);

select is(
  (select count(distinct invoice_status_id) from public.invoices where id::text like 'f1000000-%'),
  4::bigint,
  'the seeded invoices cover every status'
);

select is(
  (select count(*) from public.invoices where id::text like 'f1000000-%' and bill_to_company_id is not null),
  1::bigint,
  'one seeded invoice bills a subcontractor company'
);

select is(
  (select count(*) from public.invoices i where i.id::text like 'f1000000-%'
     and i.subtotal <> (select sum(round(coalesce(case when i.show_qty then l.quantity else l.hours end, 0) * l.unit_price, 2)) from public.invoice_lines l where l.invoice_id = i.id)),
  0::bigint,
  'every seeded subtotal is the sum of its lines'
);

select is(
  (select count(*) from public.invoices i where i.id::text like 'f1000000-%'
     and (i.gst_amount <> round(i.subtotal * i.gst_percent / 100, 2) or i.total <> i.subtotal + i.gst_amount + i.tip)),
  0::bigint,
  'every seeded total is the subtotal plus GST plus tip'
);

select is(
  (select count(*) from public.invoices i where i.id::text like 'f1000000-%'
     and i.total_hours <> (case when i.show_hours then (select coalesce(sum(l.hours), 0) from public.invoice_lines l where l.invoice_id = i.id) else 0 end)),
  0::bigint,
  'every seeded total_hours is the sum of its line hours when show_hours is enabled'
);

select is(
  (select (i.paid_on = p.paid_on, p.paid_on >= i.invoice_date, p.payment_method, p.payment_reference)::text
     from public.invoices i
     join public.payments p on p.invoice_id = i.id
    where i.id = 'f1000000-0000-0000-0000-000000000003'),
  '(t,t,"Bank transfer",EFT-0001)',
  'the paid invoice has its paid_on and payment row details'
);

select is(
  (select void_reason from public.invoices where id = 'f1000000-0000-0000-0000-000000000004'),
  'Raised for the wrong client.',
  'the void invoice has its reason'
);

select is(
  (select t.company_billed_to_id::text
     from public.invoices i
     join public.invoice_templates t on t.id = i.invoice_template_id
    where i.id = 'f1000000-0000-0000-0000-000000000002'),
  'b0000000-0000-0000-0000-000000000003',
  'the invoice billed to Maids in Pink uses the Maids in Pink billed-to template'
);

select is(
  (select (paid_amount, (select sum(p.amount) from public.payments p where p.invoice_id = i.id))::text
     from public.invoices i
    where i.id = 'f1000000-0000-0000-0000-000000000003'),
  '(715.00,715.00)',
  'the seeded paid invoice has a matching payment and materialized paid_amount'
);

select * from finish();
rollback;
