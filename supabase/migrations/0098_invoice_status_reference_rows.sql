-- 0098_invoice_status_reference_rows: install required invoice statuses on hosted projects.

insert into public.invoice_statuses (id, name) values
  ('20000000-0000-0000-0000-000000000001', 'Draft'),
  ('20000000-0000-0000-0000-000000000002', 'Sent'),
  ('20000000-0000-0000-0000-000000000003', 'Paid'),
  ('20000000-0000-0000-0000-000000000004', 'Void')
on conflict (id) do update
set name = excluded.name;
