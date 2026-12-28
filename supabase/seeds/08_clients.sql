-- Local development seed: clients. NEVER run against a hosted project. Needs 02_companies.sql.
-- The local database has 11 clients: two client scenarios for local testing and the nine clients
-- of the demo cleaning jobs.

-- Clients. Sam Newbie books for themselves (one client, one contact, the same person); Harbour Build
-- is a company with several contacts. The rest are the clients of the demo cleaning jobs in
-- 13_cleaning_jobs.sql, which needs them to exist first.
insert into public.clients (id, company_id, name, created_at)
select v.id::uuid, co.id, v.name, v.created_at::timestamp at time zone 'America/Edmonton'
from (values
  ('d0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'Sam Newbie',            '2026-02-08 10:00'),
  ('d0000000-0000-0000-0000-000000000002', 'The Tidy Team', 'Harbour Build Pty Ltd', '2026-04-17 15:45'),
  ('e1000000-0000-0000-0000-000000000001', 'The Tidy Team', 'Parker Bexley',         '2026-10-19 10:40'),
  ('e1000000-0000-0000-0000-000000000002', 'The Tidy Team', 'Drew Stanhope',         '2026-11-11 11:25'),
  ('e1000000-0000-0000-0000-000000000003', 'The Tidy Team', 'Jules Eastwood',        '2026-12-02 14:50'),
  ('e1000000-0000-0000-0000-000000000004', 'The Tidy Team', 'Quinn Hartwell',        '2026-01-12 11:00'),
  ('e1000000-0000-0000-0000-000000000007', 'Maids in Pink', 'Wren Whitcombe',        '2026-06-03 09:20'),
  ('e1000000-0000-0000-0000-000000000018', 'The Tidy Team', 'Marlow Fenwick',        '2025-11-20 14:15'),
  ('e1000000-0000-0000-0000-000000000043', 'Diamond MIP',   'Quinn Carver',          '2026-07-22 13:10'),
  ('e1000000-0000-0000-0000-000000000052', 'The Tidy Team', 'Eden Pemberton',        '2026-09-04 16:05'),
  ('e1000000-0000-0000-0000-000000000124', 'The Tidy Team', 'Uma Hadley',            '2025-10-14 09:30')
) as v(id, company, name, created_at)
join public.companies co on co.name = v.company
on conflict (id) do nothing;
