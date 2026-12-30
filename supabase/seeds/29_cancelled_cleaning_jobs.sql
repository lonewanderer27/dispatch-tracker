-- Local development seed: sample Cancelled cleaning jobs (one un-rescheduled, one rescheduled to
-- a replacement Booked job) for T3C-S124. NEVER run against a hosted project.
-- Needs 01_users.sql, 03_cleaning_types.sql, 04_cleaning_statuses.sql, 06_areas.sql,
-- 08_clients.sql, 09_contacts.sql, 12_properties.sql, 27_cleaning_job_updates.sql.
-- Safe to run more than once.

do $$
declare
  c_booked      constant uuid := '10000000-0000-0000-0000-000000000001';
  c_confirmed   constant uuid := '10000000-0000-0000-0000-000000000002';
  c_cancelled   constant uuid := '10000000-0000-0000-0000-000000000005';
  c_admin       constant uuid := '11111111-1111-1111-1111-111111111111';
  c_job_1       constant uuid := 'e3000000-0000-0000-0000-000000000901';
  c_job_2       constant uuid := 'e3000000-0000-0000-0000-000000000902';
  c_job_3       constant uuid := 'e3000000-0000-0000-0000-000000000903';
  c_client_4    constant uuid := 'e1000000-0000-0000-0000-000000000004';
  c_client_7    constant uuid := 'e1000000-0000-0000-0000-000000000007';
  c_prop_4      constant uuid := 'e2000000-0000-0000-0000-000000000004';
  c_prop_7      constant uuid := 'e2000000-0000-0000-0000-000000000007';
  v_contact_4   uuid;
  v_contact_7   uuid;
  v_regular_id  uuid;
begin
  select id into v_contact_4 from public.contacts where client_id = c_client_4 order by id limit 1;
  select id into v_contact_7 from public.contacts where client_id = c_client_7 order by id limit 1;
  select id into v_regular_id from public.cleaning_types where name = 'Regular';

  -- Insert jobs initially in Booked status so child records and status history build cleanly.
  insert into public.cleaning_jobs (
    id, schedule, client_id, property_id, contact_id, cleaning_status_id,
    hours, cleaners_needed, total_rate, pets, description, created_at
  )
  values
    (
      c_job_1,
      '2026-12-28 09:00'::timestamp at time zone 'America/Edmonton',
      c_client_4, c_prop_4, v_contact_4, c_booked,
      4, 1, 140.00, null, '4 hr regular clean (client cancelled)',
      '2026-12-21 09:00'::timestamp at time zone 'America/Edmonton'
    ),
    (
      c_job_2,
      '2026-12-25 14:00'::timestamp at time zone 'America/Edmonton',
      c_client_7, c_prop_7, v_contact_7, c_booked,
      5, 1, 175.00, null, '5 hr regular clean (rescheduled to Jan)',
      '2026-12-18 14:00'::timestamp at time zone 'America/Edmonton'
    ),
    (
      c_job_3,
      '2027-01-12 10:00'::timestamp at time zone 'America/Edmonton',
      c_client_7, c_prop_7, v_contact_7, c_booked,
      5, 1, 175.00, null, '5 hr regular clean (rescheduled)',
      '2026-12-24 10:00'::timestamp at time zone 'America/Edmonton'
    )
  on conflict (id) do nothing;

  -- Attach Regular cleaning type and standard Regular areas before cancelling.
  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select j.id, v_regular_id
    from public.cleaning_jobs j
   where j.id in (c_job_1, c_job_2, c_job_3)
     and j.cleaning_status_id <> c_cancelled
  on conflict (cleaning_job_id, cleaning_type_id) do nothing;

  insert into public.cleaning_job_areas (cleaning_job_id, area_id, priority)
  select j.id, a.id, false
    from public.cleaning_jobs j
    join public.areas a on a.name in ('Kitchen', 'Bathroom', 'Living Area', 'Floor')
   where j.id in (c_job_1, c_job_2, c_job_3)
     and j.cleaning_status_id <> c_cancelled
  on conflict (cleaning_job_id, area_id) do nothing;

  -- Transition job 1 (Booked -> Cancelled) and job 2 (Booked -> Confirmed -> Cancelled) idempotently.
  if exists (select 1 from public.cleaning_jobs where id = c_job_1 and cleaning_status_id = c_booked) then
    update public.cleaning_jobs
       set cleaning_status_id = c_cancelled,
           cancellation_reason = 'Client out of town'
     where id = c_job_1;
  end if;

  if exists (select 1 from public.cleaning_jobs where id = c_job_2 and cleaning_status_id = c_booked) then
    update public.cleaning_jobs set cleaning_status_id = c_confirmed where id = c_job_2;
  end if;

  if exists (select 1 from public.cleaning_jobs where id = c_job_2 and cleaning_status_id = c_confirmed) then
    update public.cleaning_jobs
       set cleaning_status_id = c_cancelled,
           cancellation_reason = 'Requested reschedule to January'
     where id = c_job_2;
  end if;

  -- Link job 2 -> job 3 via rescheduled_to_job_id under the trigger session guard.
  if exists (
    select 1 from public.cleaning_jobs
     where id = c_job_2 and cleaning_status_id = c_cancelled and rescheduled_to_job_id is null
  ) then
    perform set_config('app.rescheduling_job_id', c_job_2::text, true);
    update public.cleaning_jobs
       set rescheduled_to_job_id = c_job_3
     where id = c_job_2;
    perform set_config('app.rescheduling_job_id', '', true);
  end if;

  -- Normalize seeded status history actor and timestamps for realistic stepper dates.
  update public.cleaning_job_updates
     set changed_by = c_admin
   where cleaning_job_id in (c_job_1, c_job_2, c_job_3)
     and changed_by is null;

  update public.cleaning_job_updates
     set created_at = '2026-12-24 11:00'::timestamp at time zone 'America/Edmonton'
   where cleaning_job_id = c_job_1 and new_status_id = c_cancelled;

  update public.cleaning_job_updates
     set created_at = '2026-12-19 10:00'::timestamp at time zone 'America/Edmonton'
   where cleaning_job_id = c_job_2 and new_status_id = c_confirmed;

  update public.cleaning_job_updates
     set created_at = '2026-12-24 09:30'::timestamp at time zone 'America/Edmonton'
   where cleaning_job_id = c_job_2 and new_status_id = c_cancelled;
end;
$$;
