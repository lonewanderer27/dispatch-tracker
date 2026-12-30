-- 0108_cleaner_utilization_split_by_assigned:
-- 1) Split each job's effective hours evenly across its assigned cleaners (effective_hours / assigned_count)
--    in get_cleaners_hours and get_dashboard_cleaner_utilization.
-- 2) Remove the `* j.cleaners_needed` multiplier from get_dashboard_booked_hours_vs_capacity so team
--    booked hours sum each job's effective cleaning hours once (matching (hours / N) * N).

create or replace function public.get_cleaners_hours(
  p_date_from           date,
  p_date_to             date,
  p_time_zone           text   default 'America/Edmonton',
  p_cleaning_status_ids uuid[] default null
)
returns table (
  cleaner_id      uuid,
  hours_by_status jsonb,
  utilization     numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_tz           text := coalesce(p_time_zone, 'America/Edmonton');
  v_from         timestamptz;
  v_to           timestamptz;
begin
  if p_date_from is null or p_date_to is null then
    raise exception 'Date range start and end are required' using errcode = '22004';
  end if;

  if p_date_from > p_date_to then
    raise exception 'date range starts after it ends' using errcode = '22023';
  end if;

  if not public.is_valid_time_zone(v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  v_from := p_date_from::timestamp at time zone v_tz;
  v_to   := (p_date_to + 1)::timestamp at time zone v_tz;

  return query
  with active_hours as (
    select distinct on (ch.cleaner_id)
      ch.cleaner_id,
      ch.hours
    from public.cleaners_hours ch
    where ch.effective_period && daterange(p_date_from, p_date_to, '[]')
    order by
      ch.cleaner_id,
      (ch.effective_period @> p_date_from) desc,
      lower(ch.effective_period) asc nulls first
  ),
  job_shares as (
    select
      j.id as cleaning_job_id,
      s.name as status_name,
      coalesce(ext.new_hours, j.hours::numeric)
        / (select count(*)::numeric
             from public.cleaning_job_assignments a2
            where a2.cleaning_job_id = j.id) as cleaner_hours
    from public.cleaning_jobs j
    join public.cleaning_statuses s on s.id = j.cleaning_status_id
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = j.id
       order by d.created_at desc, d.new_hours desc, d.id desc
       limit 1
    ) ext on true
    where j.schedule >= v_from
      and j.schedule < v_to
      and s.id <> v_cancelled_id
      and (coalesce(cardinality(p_cleaning_status_ids), 0) = 0
           or j.cleaning_status_id = any (p_cleaning_status_ids))
      and exists (
        select 1
          from public.cleaning_job_assignments a0
         where a0.cleaning_job_id = j.id
      )
  ),
  job_hours_by_status as (
    select
      a.cleaner_id,
      js.status_name,
      coalesce(sum(js.cleaner_hours), 0)::numeric as raw_hours,
      coalesce(trim_scale(round(sum(js.cleaner_hours), 2)), 0) as hours
    from public.cleaning_job_assignments a
    join job_shares js on js.cleaning_job_id = a.cleaning_job_id
    group by a.cleaner_id, js.status_name
  ),
  cleaner_status_totals as (
    select
      c.id as cleaner_id,
      coalesce(
        jsonb_object_agg(s.name, coalesce(jhs.hours, 0)),
        '{}'::jsonb
      ) as hours_by_status,
      coalesce(sum(jhs.raw_hours), 0)::numeric as total_hours
    from public.cleaners c
    join public.cleaning_statuses s on s.id <> v_cancelled_id
    left join job_hours_by_status jhs
      on jhs.cleaner_id = c.id
     and jhs.status_name = s.name
    group by c.id
  )
  select
    cst.cleaner_id,
    cst.hours_by_status,
    case
      when ah.hours is null then null::numeric
      when ah.hours = 0 then case when cst.total_hours > 0 then 100::numeric else 0::numeric end
      else least(
        100::numeric,
        round((cst.total_hours * 100) / ah.hours, 2)
      )
    end as utilization
  from cleaner_status_totals cst
  left join active_hours ah on ah.cleaner_id = cst.cleaner_id
  order by cst.cleaner_id;
end;
$$;

create or replace function public.get_dashboard_booked_hours_vs_capacity(
  p_time_zone text default 'America/Edmonton'
)
returns table (
  day            date,
  booked_hours   numeric,
  capacity_hours numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz           text        := public.dashboard_validate_tz(p_time_zone);
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_today        date        := (now() at time zone v_tz)::date;
  v_from         timestamptz := v_today::timestamp at time zone v_tz;
  v_to           timestamptz := (v_today + 14)::timestamp at time zone v_tz;
begin
  return query
  with days as (
    select g.d::date as day_date
    from generate_series(v_today, v_today + 13, interval '1 day') as g(d)
  ),
  booked as (
    select
      (j.schedule at time zone v_tz)::date as job_day,
      coalesce(sum(coalesce(ext.new_hours, j.hours::numeric)), 0)::numeric as hrs
    from public.cleaning_jobs j
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = j.id
       order by d.created_at desc, d.new_hours desc, d.id desc
       limit 1
    ) ext on true
    where j.cleaning_status_id <> v_cancelled_id
      and j.schedule >= v_from
      and j.schedule < v_to
    group by 1
  ),
  cap as (
    select
      d.day_date,
      coalesce(round(sum(ch.hours::numeric) / 7.0, 2), 0)::numeric as hrs
    from days d
    left join public.cleaners_hours ch
      on ch.effective_period @> d.day_date
    group by d.day_date
  )
  select
    d.day_date,
    trim_scale(coalesce(b.hrs, 0))::numeric,
    cap.hrs
  from days d
  left join booked b on b.job_day = d.day_date
  join cap on cap.day_date = d.day_date
  order by d.day_date asc;
end;
$$;

create or replace function public.get_dashboard_cleaner_utilization(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  cleaner_id          uuid,
  cleaner_name        text,
  booked_hours        numeric,
  capacity_hours      numeric,
  utilization_percent numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz           text        := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_from         timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to           timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
begin
  return query
  with days as (
    select g.d::date as day_date
    from generate_series(p_date_from, p_date_to, interval '1 day') as g(d)
  ),
  cap as (
    select
      ch.cleaner_id,
      round(sum(ch.hours::numeric / 7.0), 2) as hrs
    from days d
    join public.cleaners_hours ch on ch.effective_period @> d.day_date
    group by ch.cleaner_id
  ),
  job_shares as (
    select
      j.id as cleaning_job_id,
      coalesce(ext.new_hours, j.hours::numeric)
        / (select count(*)::numeric
             from public.cleaning_job_assignments a2
            where a2.cleaning_job_id = j.id) as cleaner_hours
    from public.cleaning_jobs j
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = j.id
       order by d.created_at desc, d.new_hours desc, d.id desc
       limit 1
    ) ext on true
    where j.cleaning_status_id <> v_cancelled_id
      and j.schedule >= v_from
      and j.schedule < v_to
      and exists (
        select 1
          from public.cleaning_job_assignments a0
         where a0.cleaning_job_id = j.id
      )
  ),
  booked as (
    select
      a.cleaner_id,
      coalesce(sum(js.cleaner_hours), 0)::numeric as hrs
    from public.cleaning_job_assignments a
    join job_shares js on js.cleaning_job_id = a.cleaning_job_id
    group by a.cleaner_id
  )
  select
    c.id,
    concat_ws(' ', c.first_name, c.middle_name, c.last_name),
    trim_scale(round(coalesce(b.hrs, 0), 2)) as booked_hours,
    cap.hrs as capacity_hours,
    case
      when cap.hrs is null then null::numeric
      when cap.hrs = 0 then case when coalesce(b.hrs, 0) > 0 then 100::numeric else 0::numeric end
      else round((coalesce(b.hrs, 0) * 100.0) / cap.hrs, 1)
    end as utilization_percent
  from public.cleaners c
  left join booked b on b.cleaner_id = c.id
  left join cap on cap.cleaner_id = c.id
  order by utilization_percent desc nulls last, booked_hours desc, c.last_name asc, c.first_name asc;
end;
$$;
