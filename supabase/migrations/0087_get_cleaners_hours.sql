-- 0087_get_cleaners_hours: compute each cleaner's rendered hours per cleaning status and
-- booked/scheduled utilization (%) over a date range [p_date_from, p_date_to] in p_time_zone.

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
  v_tz   text := coalesce(p_time_zone, 'America/Edmonton');
  v_from timestamptz;
  v_to   timestamptz;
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
    -- Prefer the period active at p_date_from when a cleaner's capacity changes mid-range;
    -- otherwise fall back to the earliest overlapping period in [p_date_from, p_date_to].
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
  job_hours_by_status as (
    select
      a.cleaner_id,
      s.name as status_name,
      coalesce(sum(j.est_hours), 0)::integer as hours
    from public.cleaning_job_assignments a
    join public.cleaning_jobs j on j.id = a.cleaning_job_id
    join public.cleaning_statuses s on s.id = j.cleaning_status_id
    where j.schedule >= v_from
      and j.schedule < v_to
      and (coalesce(cardinality(p_cleaning_status_ids), 0) = 0
           or j.cleaning_status_id = any (p_cleaning_status_ids))
    group by a.cleaner_id, s.name
  ),
  cleaner_status_totals as (
    select
      c.id as cleaner_id,
      coalesce(
        jsonb_object_agg(s.name, coalesce(jhs.hours, 0)),
        '{}'::jsonb
      ) as hours_by_status,
      coalesce(sum(jhs.hours), 0)::integer as total_hours
    from public.cleaners c
    cross join public.cleaning_statuses s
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
        round((cst.total_hours::numeric * 100) / ah.hours, 2)
      )
    end as utilization
  from cleaner_status_totals cst
  left join active_hours ah on ah.cleaner_id = cst.cleaner_id
  order by cst.cleaner_id;
end;
$$;

revoke execute on function public.get_cleaners_hours(date, date, text, uuid[]) from public, anon;
grant  execute on function public.get_cleaners_hours(date, date, text, uuid[]) to authenticated;
