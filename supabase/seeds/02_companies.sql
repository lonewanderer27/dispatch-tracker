-- Local development seed: companies. NEVER run against a hosted project.

-- Reference data: the companies we operate under, each with its pill colour (0029_color_motifs.sql).
-- Safe to run more than once: a re-run resets the colours and who works for whom to these values.
-- Fixed ids: each company's invoice template assets in Storage are in a folder named by its id.
-- Inserting a company creates its empty company_billing_details row (0068); the invoice email and GST
-- rate are set in 22_company_billing_details.sql.
-- Every company except The Tidy Team works for The Tidy Team (T3C-B59). One statement, so the
-- foreign key to row 1 is checked once all four rows exist.
insert into public.companies (id, name, color_motif, works_for_company_id) values
  ('b0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'red', null),
  ('b0000000-0000-0000-0000-000000000002', 'Total Home Care', 'cyan', 'b0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000003', 'Maids in Pink', 'magenta', 'b0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000004', 'Diamond MIP', 'blue', 'b0000000-0000-0000-0000-000000000001')
on conflict (name) do update
  set color_motif = excluded.color_motif,
      works_for_company_id = excluded.works_for_company_id;
