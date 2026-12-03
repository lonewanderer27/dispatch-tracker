-- Local development seed: clients. NEVER run against a hosted project. Needs 02_companies.sql.
-- The local database has 12 clients: two client scenarios for local testing and the ten clients
-- of the demo cleaning jobs.

-- Clients. Sam Newbie books for themselves (one client, one contact, the same person); Harbour Build
-- is a company with several contacts. The rest are the clients of the demo cleaning jobs in
-- 13_cleaning_jobs.sql, which needs them to exist first.
insert into public.clients (id, company_id, name)
select v.id::uuid, co.id, v.name
from (values
  ('d0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'Sam Newbie'),
  ('d0000000-0000-0000-0000-000000000002', 'The Tidy Team', 'Harbour Build Pty Ltd'),
  ('e1000000-0000-0000-0000-000000000001', 'The Tidy Team', 'Parker Bexley'),
  ('e1000000-0000-0000-0000-000000000002', 'The Tidy Team', 'Drew Stanhope'),
  ('e1000000-0000-0000-0000-000000000003', 'The Tidy Team', 'Jules Eastwood'),
  ('e1000000-0000-0000-0000-000000000004', 'The Tidy Team', 'Quinn Hartwell'),
  ('e1000000-0000-0000-0000-000000000007', 'Maids in Pink', 'Wren Whitcombe'),
  ('e1000000-0000-0000-0000-000000000018', 'The Tidy Team', 'Marlow Fenwick'),
  ('e1000000-0000-0000-0000-000000000023', 'Total Home Care', 'Parker Thornbury'),
  ('e1000000-0000-0000-0000-000000000043', 'Diamond MIP', 'Quinn Carver'),
  ('e1000000-0000-0000-0000-000000000052', 'The Tidy Team', 'Eden Pemberton'),
  ('e1000000-0000-0000-0000-000000000124', 'The Tidy Team', 'Uma Hadley')
) as v(id, company, name)
join public.companies co on co.name = v.company
on conflict (id) do nothing;
