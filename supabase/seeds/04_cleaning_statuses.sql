-- Local development seed: cleaning statuses. NEVER run against a hosted project.

-- Reference data: job statuses, in life-cycle order, coloured by life-cycle stage. Fixed ids:
-- cleaning_jobs defaults to Booked. Safe to run more than once.
insert into public.cleaning_statuses (id, name, color_motif, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'Booked', 'blue', 1),
  ('10000000-0000-0000-0000-000000000002', 'Confirmed', 'cyan', 2),
  ('10000000-0000-0000-0000-000000000003', 'In Progress', 'orange', 3),
  ('10000000-0000-0000-0000-000000000004', 'Done', 'green', 4),
  ('10000000-0000-0000-0000-000000000005', 'Cancelled', 'red', 5)
on conflict (id) do update
  set name        = excluded.name,
      color_motif = excluded.color_motif,
      sort_order  = excluded.sort_order;
