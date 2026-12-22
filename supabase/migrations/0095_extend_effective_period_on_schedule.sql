-- 0095_extend_effective_period_on_schedule: when a dispatcher schedules a follow-up recurring
-- clean outside effective_period, extend effective_period on both the source and new job rows to
-- include the scheduled calendar date in the active time zone.

drop function if exists public.schedule_next_cleaning_job(uuid, timestamptz);

create or replace function public.schedule_next_cleaning_job(
  p_source_job_id uuid,
  p_schedule      timestamptz,
  p_time_zone     text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_src              record;
  v_rec              record;
  v_tz               text;
  v_schedule_date    date;
  v_lower_inc        date;
  v_upper_inc        date;
  v_effective_period daterange;
  v_new_id           uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create')
     or not public.has_permission('recurring_cleaning_jobs', 'create')
     or not public.has_permission('recurring_cleaning_jobs', 'update') then
    raise exception 'You do not have permission to schedule recurring cleaning jobs'
      using errcode = '42501';
  end if;

  if p_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;

  if p_schedule < now() then
    raise exception 'The next cleaning date and time cannot be in the past' using errcode = '22023';
  end if;

  v_tz := nullif(trim(coalesce(p_time_zone, '')), '');
  if v_tz is null then
    select nullif(trim(preferred_time_zone), '')
      into v_tz
      from public.profiles
     where id = auth.uid();
  end if;
  v_tz := coalesce(v_tz, 'America/Edmonton');
  if not exists (select 1 from pg_timezone_names where name = v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  select j.*
    into v_src
    from public.cleaning_jobs j
   where j.id = p_source_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if p_schedule <= v_src.schedule then
    raise exception 'The next cleaning date and time must be after the current cleaning job'
      using errcode = '22023';
  end if;

  select r.*
    into v_rec
    from public.recurring_cleaning_jobs r
   where r.cleaning_job_id = p_source_job_id
     for update of r;
  if not found then
    raise exception 'That cleaning job is not marked as recurring' using errcode = '22023';
  end if;

  if v_rec.next_cleaning_job_id is not null then
    raise exception 'The next cleaning job has already been scheduled' using errcode = '23505';
  end if;

  v_effective_period := v_rec.effective_period;
  if v_rec.effective_period is not null then
    v_schedule_date := (p_schedule at time zone v_tz)::date;
    v_lower_inc := case
      when lower_inf(v_rec.effective_period) then null
      when lower_inc(v_rec.effective_period) then lower(v_rec.effective_period)
      else lower(v_rec.effective_period) + 1
    end;
    v_upper_inc := case
      when upper_inf(v_rec.effective_period) then null
      when upper_inc(v_rec.effective_period) then upper(v_rec.effective_period)
      else upper(v_rec.effective_period) - 1
    end;

    if v_lower_inc is not null and v_schedule_date < v_lower_inc then
      v_lower_inc := v_schedule_date;
    end if;
    if v_upper_inc is not null and v_schedule_date > v_upper_inc then
      v_upper_inc := v_schedule_date;
    end if;

    v_effective_period := case
      when v_lower_inc is null and v_upper_inc is null then null
      when v_lower_inc is not null and v_upper_inc is null then daterange(v_lower_inc, null, '[)')
      when v_lower_inc is null and v_upper_inc is not null then daterange(null, v_upper_inc, '(]')
      else daterange(v_lower_inc, v_upper_inc, '[]')
    end;
  end if;

  insert into public.cleaning_jobs (
    schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, pets, description
  )
  values (
    p_schedule,
    v_src.client_id,
    v_src.property_id,
    v_src.contact_id,
    v_src.est_hours,
    1,
    v_src.rate,
    v_src.pets,
    v_src.description
  )
  returning id into v_new_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_new_id, t.cleaning_type_id
    from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_source_job_id;

  insert into public.recurring_cleaning_jobs (cleaning_job_id, series_id, recurring_type_id, effective_period)
  values (v_new_id, v_rec.series_id, v_rec.recurring_type_id, v_effective_period);

  update public.recurring_cleaning_jobs
     set next_cleaning_job_id = v_new_id,
         effective_period     = v_effective_period
   where id = v_rec.id;

  return v_new_id;
end;
$$;

revoke execute on function public.schedule_next_cleaning_job(uuid, timestamptz, text) from public, anon;
grant  execute on function public.schedule_next_cleaning_job(uuid, timestamptz, text) to authenticated;
