-- Local development seed: recurring links for demo cleaning jobs (T3C-S114).
-- NEVER run against a hosted project. Needs 13_cleaning_jobs.sql and 0091_recurring_cleaning_jobs.sql.
-- Safe to run more than once (fixed ids and on conflict do nothing).
-- Covers all four recurring_types, linked series chains (shared series_id + next_cleaning_job_id),
-- open-ended / bounded / null effective_period ranges, and unscheduled Done/upcoming jobs.

insert into public.recurring_cleaning_jobs (
  id,
  cleaning_job_id,
  series_id,
  recurring_type_id,
  effective_period,
  next_cleaning_job_id
)
select
  v.id::uuid,
  v.cleaning_job_id::uuid,
  v.series_id::uuid,
  rt.id,
  v.effective_period::daterange,
  v.next_cleaning_job_id::uuid
from (values
  -- Series 1: Marlow Fenwick (property e2...0040) — Weekly, open-ended from Oct 2026.
  ('41000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-000000000117', '42000000-0000-0000-0000-000000000001', 'weekly',    '[2026-11-01,)',            'e3000000-0000-0000-0000-000000000136'),
  ('41000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000136', '42000000-0000-0000-0000-000000000001', 'weekly',    '[2026-11-01,)',            'e3000000-0000-0000-0000-000000000044'),
  ('41000000-0000-0000-0000-000000000003', 'e3000000-0000-0000-0000-000000000044', '42000000-0000-0000-0000-000000000001', 'weekly',    '[2026-11-01,)',            'e3000000-0000-0000-0000-000000000054'),
  ('41000000-0000-0000-0000-000000000004', 'e3000000-0000-0000-0000-000000000054', '42000000-0000-0000-0000-000000000001', 'weekly',    '[2026-11-01,)',            'e3000000-0000-0000-0000-000000000073'),
  ('41000000-0000-0000-0000-000000000005', 'e3000000-0000-0000-0000-000000000073', '42000000-0000-0000-0000-000000000001', 'weekly',    '[2026-11-01,)',            null),

  -- Series 2: Marlow Fenwick (property e2...0142) — Weekly, bounded Sep–Oct 2026.
  ('41000000-0000-0000-0000-000000000006', 'e3000000-0000-0000-0000-000000000240', '42000000-0000-0000-0000-000000000002', 'weekly',    '[2026-10-01,2026-10-31]',  'e3000000-0000-0000-0000-000000000227'),
  ('41000000-0000-0000-0000-000000000007', 'e3000000-0000-0000-0000-000000000227', '42000000-0000-0000-0000-000000000002', 'weekly',    '[2026-10-01,2026-10-31]',  'e3000000-0000-0000-0000-000000000189'),
  ('41000000-0000-0000-0000-000000000008', 'e3000000-0000-0000-0000-000000000189', '42000000-0000-0000-0000-000000000002', 'weekly',    '[2026-10-01,2026-10-31]',  null),

  -- Series 3: Quinn Hartwell (property e2...0004) — Bi-Weekly, bounded Nov–Dec 2026.
  ('41000000-0000-0000-0000-000000000009', 'e3000000-0000-0000-0000-000000000004', '42000000-0000-0000-0000-000000000003', 'bi_weekly', '[2026-11-01,2027-01-31]',  'e3000000-0000-0000-0000-000000000050'),
  ('41000000-0000-0000-0000-000000000010', 'e3000000-0000-0000-0000-000000000050', '42000000-0000-0000-0000-000000000003', 'bi_weekly', '[2026-11-01,2027-01-31]',  null),

  -- Series 4: Quinn Hartwell (property e2...0178) — Monthly, no effective period.
  ('41000000-0000-0000-0000-000000000011', 'e3000000-0000-0000-0000-000000000372', '42000000-0000-0000-0000-000000000004', 'monthly',   null,                       'e3000000-0000-0000-0000-000000000243'),
  ('41000000-0000-0000-0000-000000000012', 'e3000000-0000-0000-0000-000000000243', '42000000-0000-0000-0000-000000000004', 'monthly',   null,                       null),

  -- Series 5: Parker Bexley — Monthly, Confirmed upcoming job, open-ended from Dec 2026.
  ('41000000-0000-0000-0000-000000000013', 'e3000000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-000000000005', 'monthly',   '[2027-01-01,)',            null),

  -- Series 6: Jules Eastwood — Bi-Weekly, Confirmed upcoming job, bounded Dec 2026–Jun 2027.
  ('41000000-0000-0000-0000-000000000014', 'e3000000-0000-0000-0000-000000000003', '42000000-0000-0000-0000-000000000006', 'bi_weekly', '[2027-01-01,2027-07-31]',  null),

  -- Series 7 & 8: Eden Pemberton — Recurring (no definite next date), unscheduled Done and Booked.
  ('41000000-0000-0000-0000-000000000015', 'e3000000-0000-0000-0000-000000000066', '42000000-0000-0000-0000-000000000007', 'recurring', null,                       null),
  ('41000000-0000-0000-0000-000000000016', 'e3000000-0000-0000-0000-000000000078', '42000000-0000-0000-0000-000000000008', 'recurring', '(,2027-04-30]',            null)
) as v(id, cleaning_job_id, series_id, code, effective_period, next_cleaning_job_id)
join public.recurring_types rt on rt.code = v.code
on conflict (cleaning_job_id) do nothing;
