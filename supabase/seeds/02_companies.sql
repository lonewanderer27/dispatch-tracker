-- Local development seed: companies and subcontractor links. NEVER run against a hosted project.

-- Reference data: the companies we operate under, each with its pill colour (0029_color_motifs.sql).
-- Safe to run more than once: a re-run resets the colours, default flag, and who works for whom.
-- Fixed ids: each company's invoice template assets in Storage are in a folder named by its id.
-- Inserting a company creates its empty company_billing_details row (0068); the invoice email and GST
-- rate are set in 22_company_billing_details.sql.
-- Clear any existing default first so re-running never trips companies_single_default_idx mid-statement.
update public.companies set "default" = false where "default";

insert into public.companies (id, name, color_motif, "default") values
  ('b0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'red', true),
  ('b0000000-0000-0000-0000-000000000003', 'Maids in Pink', 'magenta', false),
  ('b0000000-0000-0000-0000-000000000004', 'Diamond MIP', 'blue', false)
on conflict (name) do update
  set color_motif = excluded.color_motif,
      "default" = excluded."default";

-- The Tidy Team works as a subcontractor for Maids in Pink and Diamond MIP.
-- Re-running resets the seeded links to these exact two relationships.
delete from public.company_subcontractors
 where company_id in (
   'b0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-000000000003',
   'b0000000-0000-0000-0000-000000000004'
 )
 or subcontractor_id in (
   'b0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-000000000003',
   'b0000000-0000-0000-0000-000000000004'
 );

insert into public.company_subcontractors (company_id, subcontractor_id) values
  ('b0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001')
on conflict (company_id, subcontractor_id) do nothing;

-- The seeded test accounts (01_users.sql) work for The Tidy Team.
update public.profiles
   set company_id = 'b0000000-0000-0000-0000-000000000001'
 where id in (
   '11111111-1111-1111-1111-111111111111',
   '22222222-2222-2222-2222-222222222222',
   '33333333-3333-3333-3333-333333333333'
 );
