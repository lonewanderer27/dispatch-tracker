-- Local development seed: invoice statuses. NEVER run against a hosted project.

-- Reference data: invoice statuses, in life-cycle order. Fixed ids: invoices defaults to Draft.
-- Safe to run more than once.
insert into public.invoice_statuses (id, name) values
  ('20000000-0000-0000-0000-000000000001', 'Draft'),
  ('20000000-0000-0000-0000-000000000002', 'Sent'),
  ('20000000-0000-0000-0000-000000000003', 'Paid'),
  ('20000000-0000-0000-0000-000000000004', 'Void'),
  ('20000000-0000-0000-0000-000000000005', 'Partially Paid')
on conflict (id) do nothing;
