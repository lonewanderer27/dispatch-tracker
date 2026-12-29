-- Local development seed: sample hour extension on an In Progress job.
-- NEVER run against a hosted project.
-- Needs 01_users.sql and 13_cleaning_jobs.sql. Safe to run more than once.

insert into public.cleaning_jobs_hour_durations (
  id, cleaning_job_id, new_hours, reason, changed_by, created_at
)
values (
  'e5000000-0000-0000-0000-000000000001',
  'e3000000-0000-0000-0000-000000000071',
  5.50,
  'Heavy buildup (kitchen / bathrooms / appliances)',
  '11111111-1111-1111-1111-111111111111',
  '2026-12-26 15:30'::timestamp at time zone 'America/Edmonton'
)
on conflict (id) do nothing;
