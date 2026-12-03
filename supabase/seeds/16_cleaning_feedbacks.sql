-- Local development seed: client feedback on cleaning jobs. NEVER run against a hosted project.
-- Needs 13_cleaning_jobs.sql. Fixed ids make it safe to run more than once.

-- Feedback (12), left the day after the clean
insert into public.cleaning_feedbacks (id, cleaning_job_id, rating, feedback, created_at)
select v.id::uuid, j.id, v.rating::integer, v.feedback, j.schedule + interval '1 day'
from (values
  ('e4000000-0000-0000-0000-000000000341', 'e3000000-0000-0000-0000-000000000341', '4', 'Happy with the result.'),
  ('e4000000-0000-0000-0000-000000000343', 'e3000000-0000-0000-0000-000000000343', '2', 'Not quite what we expected.'),
  ('e4000000-0000-0000-0000-000000000344', 'e3000000-0000-0000-0000-000000000344', '2', 'Some areas were missed.'),
  ('e4000000-0000-0000-0000-000000000349', 'e3000000-0000-0000-0000-000000000349', '2', 'Not quite what we expected.'),
  ('e4000000-0000-0000-0000-000000000351', 'e3000000-0000-0000-0000-000000000351', '4', 'Very good clean overall.'),
  ('e4000000-0000-0000-0000-000000000352', 'e3000000-0000-0000-0000-000000000352', '2', 'Not quite what we expected.'),
  ('e4000000-0000-0000-0000-000000000357', 'e3000000-0000-0000-0000-000000000357', '2', 'Not quite what we expected.'),
  ('e4000000-0000-0000-0000-000000000358', 'e3000000-0000-0000-0000-000000000358', '2', 'Some areas were missed.'),
  ('e4000000-0000-0000-0000-000000000362', 'e3000000-0000-0000-0000-000000000362', '3', 'Fine overall.'),
  ('e4000000-0000-0000-0000-000000000365', 'e3000000-0000-0000-0000-000000000365', '3', 'Fine overall.'),
  ('e4000000-0000-0000-0000-000000000372', 'e3000000-0000-0000-0000-000000000372', '4', 'Happy with the result.'),
  ('e4000000-0000-0000-0000-000000000374', 'e3000000-0000-0000-0000-000000000374', '2', 'Some areas were missed.')
) as v(id, job_id, rating, feedback)
join public.cleaning_jobs j on j.id = v.job_id::uuid
on conflict (id) do nothing;
