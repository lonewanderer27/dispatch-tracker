-- Local development seed: invoices. NEVER run against a hosted project.

-- Demo invoices issued by The Tidy Team, one per status (Draft, Sent, Paid, Void), so the Invoices list has
-- every status to show. Two bill a client and one bills a subcontractor company. Needs 02_companies.sql,
-- 08_clients.sql, 13_cleaning_jobs.sql, 20_invoice_statuses.sql, 21_invoice_templates.sql,
-- 22_company_billing_details.sql and 24_invoice_template_styles.sql
-- (The Tidy Team's GST rate is 10%). The amounts are invented for local development.
-- An invoice is inserted as a draft with its lines, then moved to its status the way the app does.
-- Safe to run more than once: each step only acts on an invoice that is still in the status it expects.

-- 1. The invoices, all drafts. Each uses its billed-to company's classic template when one exists
-- (invoice 02, billed to Maids in Pink), else the general classic template.
insert into public.invoices (
  id, issued_by_company_id, client_id, bill_to_company_id, invoice_template_id, invoice_number,
  invoice_date, due_date, notes, gst_percent, subtotal, gst_amount, total, total_hours, show_qty, show_hours
)
select v.id::uuid, 'b0000000-0000-0000-0000-000000000001', v.client_id::uuid, v.bill_to_company_id::uuid, t.id, v.invoice_number,
       v.invoice_date::date, v.due_date::date, v.notes, 10, v.subtotal, v.gst_amount, v.subtotal + v.gst_amount, v.total_hours,
       t.default_show_qty, t.default_show_hours
from (values
  ('f1000000-0000-0000-0000-000000000001', 'TT-20261226-01', '2026-12-26', '2027-01-09', null,
   'd0000000-0000-0000-0000-000000000001', null, 240.00, 24.00, 0.00),
  ('f1000000-0000-0000-0000-000000000002', 'TT-20261213-01', '2026-12-13', '2026-12-27', 'Weekly cleans for December.',
   null, 'b0000000-0000-0000-0000-000000000003', 170.00, 17.00, 2.00),
  ('f1000000-0000-0000-0000-000000000003', 'TT-20261129-01', '2026-11-29', '2026-12-13', 'Thank you for your business.',
   'd0000000-0000-0000-0000-000000000002', null, 650.00, 65.00, 0.00),
  ('f1000000-0000-0000-0000-000000000004', 'TT-20261117-01', '2026-11-17', null, null,
   'e1000000-0000-0000-0000-000000000002', null, 180.00, 18.00, 0.00)
) as v(id, invoice_number, invoice_date, due_date, notes, client_id, bill_to_company_id, subtotal, gst_amount, total_hours)
join public.invoice_templates t
  on t.company_id = 'b0000000-0000-0000-0000-000000000001'
 and t.company_billed_to_id is not distinct from v.bill_to_company_id::uuid
 and t.variant = 'classic' and t.version = 1 and not t.draft
on conflict (id) do nothing;

-- 2. Their lines. Only a draft takes lines, so a re-run adds none to an invoice that has moved on.
insert into public.invoice_lines (invoice_id, position, description, quantity, hours, unit_price)
select v.invoice_id::uuid, v.position, v.description, v.quantity, v.hours, v.unit_price
from (values
  ('f1000000-0000-0000-0000-000000000001', 1, 'Regular clean, 2 BR', 2.00, null::numeric, 120.00),
  ('f1000000-0000-0000-0000-000000000002', 1, 'Weekly clean, subcontracted', null::numeric, 2.00, 85.00),
  ('f1000000-0000-0000-0000-000000000003', 1, 'Move-out clean, 4 BR', 1.00, null::numeric, 500.00),
  ('f1000000-0000-0000-0000-000000000003', 2, 'Oven and fridge', 1.00, null::numeric, 150.00),
  ('f1000000-0000-0000-0000-000000000004', 1, 'Regular clean, 1 BR', 1.00, null::numeric, 180.00)
) as v(invoice_id, position, description, quantity, hours, unit_price)
where exists (
  select 1 from public.invoices i
  where i.id = v.invoice_id::uuid and i.invoice_status_id = '20000000-0000-0000-0000-000000000001'  -- Draft
)
on conflict (invoice_id, position) do nothing;

-- 2b. The cleaning jobs they cover. 02 (billed to Maids in Pink) covers two Done jobs of its client
-- Wren Whitcombe (T3C-F81, T3C-S84). Only a draft takes links, so a re-run adds none once it has moved on.
insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
select v.invoice_id::uuid, v.cleaning_job_id::uuid
from (values
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000007'),
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000193')
) as v(invoice_id, cleaning_job_id)
where exists (
  select 1 from public.invoices i
  where i.id = v.invoice_id::uuid and i.invoice_status_id = '20000000-0000-0000-0000-000000000001'  -- Draft
)
on conflict (invoice_id, cleaning_job_id) do nothing;

-- 3. Move them on: 02 and 03 are sent, 03 records its full payment and becomes paid, 04 is sent then voided. 01 stays a draft.
update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000002'  -- Sent
 where id in ('f1000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000003', 'f1000000-0000-0000-0000-000000000004')
   and invoice_status_id = '20000000-0000-0000-0000-000000000001';  -- Draft

insert into public.payments (id, invoice_id, amount, paid_on, payment_method, payment_reference)
select 'f2000000-0000-0000-0000-000000000001'::uuid, i.id, i.total, '2026-12-08'::date, 'Bank transfer', 'EFT-0001'
  from public.invoices i
 where i.id = 'f1000000-0000-0000-0000-000000000003'
   and i.invoice_status_id = '20000000-0000-0000-0000-000000000002'  -- Sent
on conflict (id) do nothing;

update public.invoices
   set invoice_status_id = '20000000-0000-0000-0000-000000000003',  -- Paid
       paid_on = '2026-12-08'
 where id = 'f1000000-0000-0000-0000-000000000003'
   and invoice_status_id = '20000000-0000-0000-0000-000000000002';  -- Sent

update public.invoices
   set invoice_status_id = '20000000-0000-0000-0000-000000000004',  -- Void
       void_reason = 'Raised for the wrong client.'
 where id = 'f1000000-0000-0000-0000-000000000004'
   and invoice_status_id = '20000000-0000-0000-0000-000000000002';  -- Sent
