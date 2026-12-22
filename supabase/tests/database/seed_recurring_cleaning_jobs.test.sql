-- pgTAP: seeded recurring_cleaning_jobs rows load cleanly, cover all cadences, and are idempotent.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*) from public.recurring_cleaning_jobs),
  16::bigint,
  'seed creates 16 recurring_cleaning_jobs rows'
);

select set_eq(
  $$select distinct rt.code
      from public.recurring_cleaning_jobs rj
      join public.recurring_types rt on rt.id = rj.recurring_type_id$$,
  $$values ('recurring'), ('weekly'), ('bi_weekly'), ('monthly')$$,
  'seeded recurring jobs cover all four recurring types'
);

select is(
  (select count(*)
     from public.recurring_cleaning_jobs rj
     join public.cleaning_jobs src on src.id = rj.cleaning_job_id
     join public.cleaning_jobs nxt on nxt.id = rj.next_cleaning_job_id
    where src.client_id <> nxt.client_id),
  0::bigint,
  'every linked next_cleaning_job_id belongs to the same client as the source job'
);

select ok(
  exists (
    select 1
      from public.recurring_cleaning_jobs rj
      join public.cleaning_jobs j on j.id = rj.cleaning_job_id
     where j.cleaning_status_id = '10000000-0000-0000-0000-000000000004'
       and rj.next_cleaning_job_id is null
  ),
  'at least one seeded Done recurring job has no next job scheduled yet'
);

select results_eq(
  $$select recurring_type_name
      from public.get_cleaning_jobs(
        p_recurring_type_ids => array['40000000-0000-0000-0000-000000000002']::uuid[],
        p_page_size => 100
      )
     where id = 'e3000000-0000-0000-0000-000000000073'$$,
  $$values ('Weekly'::text)$$,
  'get_cleaning_jobs returns and filters seeded recurring jobs'
);

-- Re-running the seed insert creates no duplicate rows.
insert into public.recurring_cleaning_jobs (
  id, cleaning_job_id, series_id, recurring_type_id, effective_period, next_cleaning_job_id
)
values (
  '41000000-0000-0000-0000-000000000013',
  'e3000000-0000-0000-0000-000000000001',
  '42000000-0000-0000-0000-000000000005',
  '40000000-0000-0000-0000-000000000004',
  '[2026-12-01,)',
  null
)
on conflict (cleaning_job_id) do nothing;

select is(
  (select count(*) from public.recurring_cleaning_jobs),
  16::bigint,
  'seeding recurring_cleaning_jobs twice creates no extra rows'
);

select * from finish();
rollback;
