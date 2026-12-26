-- Local development seed: realistic multi-step cleaning job status history in cleaning_job_updates.
-- NEVER run against a hosted project.
-- Needs 01_users.sql, 04_cleaning_statuses.sql and 13_cleaning_jobs.sql.
-- Safe to run more than once.

do $$
declare
  c_booked      constant uuid := '10000000-0000-0000-0000-000000000001';
  c_confirmed   constant uuid := '10000000-0000-0000-0000-000000000002';
  c_in_progress constant uuid := '10000000-0000-0000-0000-000000000003';
  c_done        constant uuid := '10000000-0000-0000-0000-000000000004';
  c_admin       constant uuid := '11111111-1111-1111-1111-111111111111';
  v_job         record;
  v_confirmed   timestamptz;
begin
  for v_job in
    select j.id, j.cleaning_status_id, j.created_at, j.schedule, j.est_hours
      from public.cleaning_jobs j
     where j.id::text like 'e3000000-%'
       and (select count(*) from public.cleaning_job_updates u where u.cleaning_job_id = j.id) = 1
       and exists (
         select 1 from public.cleaning_job_updates u
          where u.cleaning_job_id = j.id
            and u.old_status_id is null
            and u.new_status_id = j.cleaning_status_id
            and u.changed_by is null
       )
  loop
    if v_job.cleaning_status_id = c_booked then
      update public.cleaning_job_updates
         set changed_by = c_admin
       where cleaning_job_id = v_job.id
         and changed_by is null;
      continue;
    end if;

    delete from public.cleaning_job_updates where cleaning_job_id = v_job.id;

    v_confirmed := least(v_job.created_at + interval '1 day', v_job.schedule - interval '1 hour');

    insert into public.cleaning_job_updates (
      cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
    ) values (
      v_job.id, null, c_booked, c_admin, v_job.created_at
    );

    if v_job.cleaning_status_id in (c_confirmed, c_in_progress, c_done) then
      insert into public.cleaning_job_updates (
        cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
      ) values (
        v_job.id, c_booked, c_confirmed, c_admin, v_confirmed
      );
    end if;

    if v_job.cleaning_status_id in (c_in_progress, c_done) then
      insert into public.cleaning_job_updates (
        cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
      ) values (
        v_job.id, c_confirmed, c_in_progress, c_admin, v_job.schedule
      );
    end if;

    if v_job.cleaning_status_id = c_done then
      insert into public.cleaning_job_updates (
        cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
      ) values (
        v_job.id, c_in_progress, c_done, c_admin, v_job.schedule + make_interval(hours => v_job.est_hours)
      );
    end if;
  end loop;
end;
$$;
