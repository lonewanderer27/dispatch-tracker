-- 0104_dashboard_rpcs: covering/partial indexes and 14 single-purpose security-invoker RPCs for
-- Operations and Business Owner dashboard KPIs, live worklists, and charts (T3C-B131).

-- ============================================================================
-- 1. Partial & covering indexes for dashboard aggregations
-- ============================================================================

create index cleaning_jobs_active_schedule_idx
  on public.cleaning_jobs (schedule)
  include (cleaning_status_id, client_id, est_hours, cleaners_needed, rate)
  where cleaning_status_id <> '10000000-0000-0000-0000-000000000005';

create index cleaning_jobs_cancelled_unrescheduled_idx
  on public.cleaning_jobs (schedule desc)
  include (client_id, rate, cancellation_reason)
  where cleaning_status_id = '10000000-0000-0000-0000-000000000005'
    and rescheduled_to_job_id is null;

create index cleaning_jobs_cancelled_schedule_idx
  on public.cleaning_jobs (schedule)
  include (rate, rescheduled_to_job_id)
  where cleaning_status_id = '10000000-0000-0000-0000-000000000005';

create index invoices_billed_date_idx
  on public.invoices (invoice_date)
  include (subtotal, total, bill_to_company_id, client_id)
  where invoice_status_id not in (
    '20000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000004'
  );

create index invoices_open_receivables_idx
  on public.invoices (due_date)
  include (total, paid_amount)
  where invoice_status_id in (
    '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000005'
  );

create index payments_paid_on_idx
  on public.payments (paid_on)
  include (amount, payment_method);

create index cleaning_job_updates_status_created_idx
  on public.cleaning_job_updates (new_status_id, created_at)
  include (cleaning_job_id);

create index invoices_updates_status_created_idx
  on public.invoices_updates (new_status_id, created_at)
  include (invoice_id);

-- ============================================================================
-- 2. Shared input validators
-- ============================================================================

create function public.dashboard_validate_tz(
  p_time_zone text default 'America/Edmonton'
)
returns text
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_tz text := coalesce(nullif(trim(p_time_zone), ''), 'America/Edmonton');
begin
  if not public.is_valid_time_zone(v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;
  return v_tz;
end;
$$;

revoke execute on function public.dashboard_validate_tz(text) from public, anon;
grant  execute on function public.dashboard_validate_tz(text) to authenticated;

create function public.dashboard_validate_range(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns text
language plpgsql
stable
security invoker
set search_path = public
as $$
begin
  if p_date_from is null or p_date_to is null then
    raise exception 'Date range start and end are required' using errcode = '22004';
  end if;
  if p_date_from > p_date_to then
    raise exception 'date range starts after it ends' using errcode = '22023';
  end if;
  return public.dashboard_validate_tz(p_time_zone);
end;
$$;

revoke execute on function public.dashboard_validate_range(date, date, text) from public, anon;
grant  execute on function public.dashboard_validate_range(date, date, text) to authenticated;

-- ============================================================================
-- 3. KPIs & Live Worklists
-- ============================================================================

create function public.get_dashboard_kpis(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  prev_from               date,
  prev_to                 date,
  invoiced_revenue        numeric,
  prev_invoiced_revenue   numeric,
  cash_collected          numeric,
  prev_cash_collected     numeric,
  new_clients             bigint,
  prev_new_clients        bigint,
  outstanding_receivables numeric,
  overdue_receivables     numeric,
  unbilled_revenue        numeric,
  unbilled_job_count      bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz             text := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_draft_id       constant uuid := '20000000-0000-0000-0000-000000000001';
  v_sent_id        constant uuid := '20000000-0000-0000-0000-000000000002';
  v_void_id        constant uuid := '20000000-0000-0000-0000-000000000004';
  v_partial_id     constant uuid := '20000000-0000-0000-0000-000000000005';
  v_done_id        constant uuid := '10000000-0000-0000-0000-000000000004';
  v_is_full_months boolean :=
    p_date_from = date_trunc('month', p_date_from)::date
    and p_date_to = (date_trunc('month', p_date_to) + interval '1 month - 1 day')::date;
  v_months         integer :=
    (extract(year from p_date_to)::integer - extract(year from p_date_from)::integer) * 12
    + extract(month from p_date_to)::integer - extract(month from p_date_from)::integer + 1;
  v_days           integer := (p_date_to - p_date_from) + 1;
  v_prev_from_date date    := case
    when v_is_full_months then (p_date_from - make_interval(months => v_months))::date
    else p_date_from - v_days
  end;
  v_prev_to_date   date    := p_date_from - 1;
  v_from           timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to             timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
  v_prev_from      timestamptz := v_prev_from_date::timestamp at time zone v_tz;
  v_today          date        := (now() at time zone v_tz)::date;
begin
  return query
  with inv as (
    select
      coalesce(sum(i.subtotal) filter (where i.invoice_date between p_date_from and p_date_to), 0)::numeric as cur_rev,
      coalesce(sum(i.subtotal) filter (where i.invoice_date between v_prev_from_date and v_prev_to_date), 0)::numeric as prev_rev
    from public.invoices i
    where i.invoice_status_id not in (v_draft_id, v_void_id)
      and i.invoice_date between v_prev_from_date and p_date_to
  ),
  pay as (
    select
      coalesce(sum(p.amount) filter (where p.paid_on between p_date_from and p_date_to), 0)::numeric as cur_cash,
      coalesce(sum(p.amount) filter (where p.paid_on between v_prev_from_date and v_prev_to_date), 0)::numeric as prev_cash
    from public.payments p
    where p.paid_on between v_prev_from_date and p_date_to
  ),
  cli as (
    select
      count(*) filter (where cl.created_at >= v_from and cl.created_at < v_to)::bigint as cur_cli,
      count(*) filter (where cl.created_at >= v_prev_from and cl.created_at < v_from)::bigint as prev_cli
    from public.clients cl
    where cl.created_at >= v_prev_from
      and cl.created_at < v_to
  ),
  rec as (
    select
      coalesce(sum(i.total - i.paid_amount), 0)::numeric as outstanding,
      coalesce(sum(i.total - i.paid_amount) filter (where i.due_date < v_today), 0)::numeric as overdue
    from public.invoices i
    where i.invoice_status_id in (v_sent_id, v_partial_id)
  ),
  unbilled as (
    select
      coalesce(sum(j.rate), 0)::numeric as total_rate,
      count(*)::bigint as job_count
    from public.cleaning_jobs j
    where j.cleaning_status_id = v_done_id
      and not exists (
        select 1
        from public.invoice_cleaning_jobs icj
        join public.invoices inv2 on inv2.id = icj.invoice_id
        where icj.cleaning_job_id = j.id
          and inv2.invoice_status_id <> v_void_id
      )
  )
  select
    v_prev_from_date,
    v_prev_to_date,
    inv.cur_rev,
    inv.prev_rev,
    pay.cur_cash,
    pay.prev_cash,
    cli.cur_cli,
    cli.prev_cli,
    rec.outstanding,
    rec.overdue,
    unbilled.total_rate,
    unbilled.job_count
  from inv, pay, cli, rec, unbilled;
end;
$$;

revoke execute on function public.get_dashboard_kpis(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_kpis(date, date, text) to authenticated;

create function public.get_dashboard_worklists(
  p_time_zone text    default 'America/Edmonton',
  p_limit     integer default 5
)
returns table (
  understaffed_count              bigint,
  understaffed_items              jsonb,
  past_not_done_count             bigint,
  past_not_done_items             jsonb,
  done_not_invoiced_count         bigint,
  done_not_invoiced_total         numeric,
  done_not_invoiced_items         jsonb,
  cancelled_not_rescheduled_count bigint,
  cancelled_not_rescheduled_items jsonb
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz           text := public.dashboard_validate_tz(p_time_zone);
  v_now          timestamptz := now();
  v_booked_id    constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id constant uuid := '10000000-0000-0000-0000-000000000002';
  v_done_id      constant uuid := '10000000-0000-0000-0000-000000000004';
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_void_id      constant uuid := '20000000-0000-0000-0000-000000000004';
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'Limit must be between 1 and 50' using errcode = '22023';
  end if;

  return query
  with understaffed_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      coalesce(ac.assigned_count, 0) as assigned_count,
      j.cleaners_needed,
      count(*) over () as total_count
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    left join lateral (
      select count(*)::integer as assigned_count
      from public.cleaning_job_assignments a
      where a.cleaning_job_id = j.id
    ) ac on true
    where j.cleaning_status_id in (v_booked_id, v_confirmed_id)
      and j.schedule >= v_now
      and coalesce(ac.assigned_count, 0) < j.cleaners_needed
    order by j.schedule asc, j.id asc
    limit p_limit
  ),
  understaffed_agg as (
    select
      coalesce(max(u.total_count), 0)::bigint as cnt,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', u.id,
            'schedule', u.schedule,
            'client_name', u.client_name,
            'assigned_count', u.assigned_count,
            'cleaners_needed', u.cleaners_needed
          )
          order by u.schedule asc, u.id asc
        ),
        '[]'::jsonb
      ) as items
    from understaffed_rows u
  ),
  past_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      cs.name as status_name,
      cs.color_motif as status_color,
      count(*) over () as total_count
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    join public.cleaning_statuses cs on cs.id = j.cleaning_status_id
    where j.cleaning_status_id not in (v_done_id, v_cancelled_id)
      and j.schedule < v_now
    order by j.schedule desc, j.id asc
    limit p_limit
  ),
  past_agg as (
    select
      coalesce(max(p.total_count), 0)::bigint as cnt,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'schedule', p.schedule,
            'client_name', p.client_name,
            'status_name', p.status_name,
            'status_color', p.status_color
          )
          order by p.schedule desc, p.id asc
        ),
        '[]'::jsonb
      ) as items
    from past_rows p
  ),
  uninvoiced_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      j.rate,
      count(*) over () as total_count,
      sum(j.rate) over () as total_amount
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    where j.cleaning_status_id = v_done_id
      and not exists (
        select 1
        from public.invoice_cleaning_jobs icj
        join public.invoices inv on inv.id = icj.invoice_id
        where icj.cleaning_job_id = j.id
          and inv.invoice_status_id <> v_void_id
      )
    order by j.schedule desc, j.id asc
    limit p_limit
  ),
  uninvoiced_agg as (
    select
      coalesce(max(u.total_count), 0)::bigint as cnt,
      coalesce(max(u.total_amount), 0)::numeric as total_rate,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', u.id,
            'schedule', u.schedule,
            'client_name', u.client_name,
            'rate', u.rate
          )
          order by u.schedule desc, u.id asc
        ),
        '[]'::jsonb
      ) as items
    from uninvoiced_rows u
  ),
  cancelled_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      j.cancellation_reason,
      j.rate,
      count(*) over () as total_count
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    where j.cleaning_status_id = v_cancelled_id
      and j.rescheduled_to_job_id is null
    order by j.schedule desc, j.id asc
    limit p_limit
  ),
  cancelled_agg as (
    select
      coalesce(max(c.total_count), 0)::bigint as cnt,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', c.id,
            'schedule', c.schedule,
            'client_name', c.client_name,
            'cancellation_reason', c.cancellation_reason,
            'rate', c.rate
          )
          order by c.schedule desc, c.id asc
        ),
        '[]'::jsonb
      ) as items
    from cancelled_rows c
  )
  select
    ua.cnt, ua.items,
    pa.cnt, pa.items,
    ia.cnt, ia.total_rate, ia.items,
    ca.cnt, ca.items
  from understaffed_agg ua, past_agg pa, uninvoiced_agg ia, cancelled_agg ca;
end;
$$;

revoke execute on function public.get_dashboard_worklists(text, integer) from public, anon;
grant  execute on function public.get_dashboard_worklists(text, integer) to authenticated;

-- ============================================================================
-- 4. Operations Chart RPCs (7 separate RPCs)
-- ============================================================================

create function public.get_dashboard_jobs_week_by_status(
  p_time_zone text default 'America/Edmonton'
)
returns table (
  day         date,
  status_id   uuid,
  status_name text,
  color_motif text,
  sort_order  integer,
  job_count   bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz         text        := public.dashboard_validate_tz(p_time_zone);
  v_today      date        := (now() at time zone v_tz)::date;
  v_week_start date        := date_trunc('week', v_today::timestamp)::date;
  v_from       timestamptz := v_week_start::timestamp at time zone v_tz;
  v_to         timestamptz := (v_week_start + 7)::timestamp at time zone v_tz;
begin
  return query
  with days as (
    select g.d::date as day_date
    from generate_series(v_week_start, v_week_start + 6, interval '1 day') as g(d)
  ),
  counts as (
    select
      (j.schedule at time zone v_tz)::date as job_day,
      j.cleaning_status_id,
      count(*)::bigint as cnt
    from public.cleaning_jobs j
    where j.schedule >= v_from
      and j.schedule < v_to
    group by 1, 2
  )
  select
    d.day_date,
    s.id,
    s.name,
    s.color_motif,
    s.sort_order,
    coalesce(c.cnt, 0)::bigint
  from days d
  cross join public.cleaning_statuses s
  left join counts c
    on c.job_day = d.day_date
   and c.cleaning_status_id = s.id
  order by d.day_date asc, s.sort_order asc, s.name asc;
end;
$$;

revoke execute on function public.get_dashboard_jobs_week_by_status(text) from public, anon;
grant  execute on function public.get_dashboard_jobs_week_by_status(text) to authenticated;

create function public.get_dashboard_booked_hours_vs_capacity(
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
      coalesce(sum(j.est_hours * j.cleaners_needed), 0)::numeric as hrs
    from public.cleaning_jobs j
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
    coalesce(b.hrs, 0)::numeric,
    cap.hrs
  from days d
  left join booked b on b.job_day = d.day_date
  join cap on cap.day_date = d.day_date
  order by d.day_date asc;
end;
$$;

revoke execute on function public.get_dashboard_booked_hours_vs_capacity(text) from public, anon;
grant  execute on function public.get_dashboard_booked_hours_vs_capacity(text) to authenticated;

create function public.get_dashboard_cleaner_utilization(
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
  booked as (
    select
      a.cleaner_id,
      coalesce(sum(j.est_hours), 0)::numeric as hrs
    from public.cleaning_job_assignments a
    join public.cleaning_jobs j on j.id = a.cleaning_job_id
    where j.cleaning_status_id <> v_cancelled_id
      and j.schedule >= v_from
      and j.schedule < v_to
    group by a.cleaner_id
  )
  select
    c.id,
    concat_ws(' ', c.first_name, c.middle_name, c.last_name),
    coalesce(b.hrs, 0)::numeric as booked_hours,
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

revoke execute on function public.get_dashboard_cleaner_utilization(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_cleaner_utilization(date, date, text) to authenticated;

create function public.get_dashboard_jobs_by_cleaning_type(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  cleaning_type_id uuid,
  type_name        text,
  color_motif      text,
  job_count        bigint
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
  select
    ct.id,
    coalesce(ct.name, 'Unspecified'),
    coalesce(ct.color_motif, 'default'),
    count(*)::bigint as job_count
  from public.cleaning_jobs j
  left join public.cleaning_job_cleaning_types jct on jct.cleaning_job_id = j.id
  left join public.cleaning_types ct on ct.id = jct.cleaning_type_id
  where j.cleaning_status_id <> v_cancelled_id
    and j.schedule >= v_from
    and j.schedule < v_to
  group by ct.id, coalesce(ct.name, 'Unspecified'), coalesce(ct.color_motif, 'default')
  order by job_count desc, coalesce(ct.name, 'Unspecified') asc;
end;
$$;

revoke execute on function public.get_dashboard_jobs_by_cleaning_type(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_jobs_by_cleaning_type(date, date, text) to authenticated;

create function public.get_dashboard_recurring_vs_one_off(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  category    text,
  color_motif text,
  sort_order  integer,
  job_count   bigint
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
  select
    coalesce(rt.name, 'One-off') as category,
    coalesce(rt.color_motif, 'default') as color_motif,
    coalesce(rt.sort_order, 0) as sort_order,
    count(*)::bigint as job_count
  from public.cleaning_jobs j
  left join public.recurring_cleaning_jobs rcj on rcj.cleaning_job_id = j.id
  left join public.recurring_types rt on rt.id = rcj.recurring_type_id
  where j.cleaning_status_id <> v_cancelled_id
    and j.schedule >= v_from
    and j.schedule < v_to
  group by 1, 2, 3
  order by sort_order asc, category asc;
end;
$$;

revoke execute on function public.get_dashboard_recurring_vs_one_off(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_recurring_vs_one_off(date, date, text) to authenticated;

create function public.get_dashboard_cancellations_by_month(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  month_start           date,
  rescheduled_count     bigint,
  not_rescheduled_count bigint,
  cancellation_rate     numeric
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
  v_m_start      date        := date_trunc('month', p_date_from)::date;
  v_m_end        date        := date_trunc('month', p_date_to)::date;
begin
  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  cancels as (
    select
      date_trunc('month', u.created_at at time zone v_tz)::date as m_start,
      count(*) filter (where j.rescheduled_to_job_id is not null)::bigint as resched,
      count(*) filter (where j.rescheduled_to_job_id is null)::bigint as lost
    from public.cleaning_job_updates u
    join public.cleaning_jobs j on j.id = u.cleaning_job_id
    where u.new_status_id = v_cancelled_id
      and u.created_at >= v_from
      and u.created_at < v_to
      and j.cleaning_status_id = v_cancelled_id
    group by 1
  ),
  active_jobs as (
    select
      date_trunc('month', j.schedule at time zone v_tz)::date as m_start,
      count(*)::bigint as active_cnt
    from public.cleaning_jobs j
    where j.cleaning_status_id <> v_cancelled_id
      and j.schedule >= v_from
      and j.schedule < v_to
    group by 1
  )
  select
    m.m_start,
    coalesce(c.resched, 0)::bigint,
    coalesce(c.lost, 0)::bigint,
    case
      when (coalesce(c.resched, 0) + coalesce(c.lost, 0) + coalesce(a.active_cnt, 0)) = 0
        then 0::numeric
      else round(
        ((coalesce(c.resched, 0) + coalesce(c.lost, 0)) * 100.0)
        / (coalesce(c.resched, 0) + coalesce(c.lost, 0) + coalesce(a.active_cnt, 0)),
        1
      )
    end as cancellation_rate
  from months m
  left join cancels c on c.m_start = m.m_start
  left join active_jobs a on a.m_start = m.m_start
  order by m.m_start asc;
end;
$$;

revoke execute on function public.get_dashboard_cancellations_by_month(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_cancellations_by_month(date, date, text) to authenticated;

-- ============================================================================
-- 5. Business Owner Chart RPCs (6 breakdown & trend RPCs)
-- ============================================================================

create function public.get_dashboard_invoiced_vs_collected(
  p_date_from date,
  p_date_to   date
)
returns table (
  month_start      date,
  invoiced_amount  numeric,
  collected_amount numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_draft_id constant uuid := '20000000-0000-0000-0000-000000000001';
  v_void_id  constant uuid := '20000000-0000-0000-0000-000000000004';
  v_m_start  date;
  v_m_end    date;
begin
  perform public.dashboard_validate_range(p_date_from, p_date_to);
  v_m_start := date_trunc('month', p_date_from)::date;
  v_m_end   := date_trunc('month', p_date_to)::date;

  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  inv as (
    select
      date_trunc('month', i.invoice_date)::date as m_start,
      coalesce(sum(i.subtotal), 0)::numeric as total_inv
    from public.invoices i
    where i.invoice_status_id not in (v_draft_id, v_void_id)
      and i.invoice_date between p_date_from and p_date_to
    group by 1
  ),
  pay as (
    select
      date_trunc('month', p.paid_on)::date as m_start,
      coalesce(sum(p.amount), 0)::numeric as total_paid
    from public.payments p
    where p.paid_on between p_date_from and p_date_to
    group by 1
  )
  select
    m.m_start,
    coalesce(inv.total_inv, 0)::numeric,
    coalesce(pay.total_paid, 0)::numeric
  from months m
  left join inv on inv.m_start = m.m_start
  left join pay on pay.m_start = m.m_start
  order by m.m_start asc;
end;
$$;

revoke execute on function public.get_dashboard_invoiced_vs_collected(date, date) from public, anon;
grant  execute on function public.get_dashboard_invoiced_vs_collected(date, date) to authenticated;

create function public.get_dashboard_receivables_aging(
  p_time_zone text default 'America/Edmonton'
)
returns table (
  bucket        text,
  sort_order    integer,
  amount        numeric,
  invoice_count bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz         text        := public.dashboard_validate_tz(p_time_zone);
  v_sent_id    constant uuid := '20000000-0000-0000-0000-000000000002';
  v_partial_id constant uuid := '20000000-0000-0000-0000-000000000005';
  v_today      date        := (now() at time zone v_tz)::date;
begin
  return query
  with buckets(bucket_name, bucket_order) as (
    values
      ('Not due', 1),
      ('0–30 days', 2),
      ('31–60 days', 3),
      ('61–90 days', 4),
      ('90+ days', 5)
  ),
  open_inv as (
    select
      case
        when i.due_date is null or i.due_date >= v_today then 'Not due'
        when v_today - i.due_date <= 30 then '0–30 days'
        when v_today - i.due_date <= 60 then '31–60 days'
        when v_today - i.due_date <= 90 then '61–90 days'
        else '90+ days'
      end as bucket_name,
      (i.total - i.paid_amount)::numeric as balance
    from public.invoices i
    where i.invoice_status_id in (v_sent_id, v_partial_id)
      and (i.total - i.paid_amount) > 0
  )
  select
    b.bucket_name,
    b.bucket_order,
    coalesce(sum(o.balance), 0)::numeric,
    count(o.balance)::bigint
  from buckets b
  left join open_inv o on o.bucket_name = b.bucket_name
  group by b.bucket_name, b.bucket_order
  order by b.bucket_order asc;
end;
$$;

revoke execute on function public.get_dashboard_receivables_aging(text) from public, anon;
grant  execute on function public.get_dashboard_receivables_aging(text) to authenticated;

create function public.get_dashboard_revenue_by_company(
  p_date_from date,
  p_date_to   date
)
returns table (
  company_id   uuid,
  company_name text,
  color_motif  text,
  revenue      numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_draft_id constant uuid := '20000000-0000-0000-0000-000000000001';
  v_void_id  constant uuid := '20000000-0000-0000-0000-000000000004';
begin
  perform public.dashboard_validate_range(p_date_from, p_date_to);

  return query
  select
    i.bill_to_company_id,
    coalesce(c.name, 'Direct clients'),
    coalesce(c.color_motif, 'default'),
    coalesce(sum(i.subtotal), 0)::numeric as revenue
  from public.invoices i
  left join public.companies c on c.id = i.bill_to_company_id
  where i.invoice_status_id not in (v_draft_id, v_void_id)
    and i.invoice_date between p_date_from and p_date_to
  group by i.bill_to_company_id, coalesce(c.name, 'Direct clients'), coalesce(c.color_motif, 'default')
  order by revenue desc, coalesce(c.name, 'Direct clients') asc;
end;
$$;

revoke execute on function public.get_dashboard_revenue_by_company(date, date) from public, anon;
grant  execute on function public.get_dashboard_revenue_by_company(date, date) to authenticated;

create function public.get_dashboard_days_to_pay_and_invoice(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  month_start         date,
  avg_days_to_pay     numeric,
  avg_days_to_invoice numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz      text        := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_sent_id constant uuid := '20000000-0000-0000-0000-000000000002';
  v_paid_id constant uuid := '20000000-0000-0000-0000-000000000003';
  v_done_id constant uuid := '10000000-0000-0000-0000-000000000004';
  v_from    timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to      timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
  v_m_start date        := date_trunc('month', p_date_from)::date;
  v_m_end   date        := date_trunc('month', p_date_to)::date;
begin
  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  first_sent as (
    select
      iu.invoice_id,
      min(iu.created_at) as sent_at
    from public.invoices_updates iu
    where iu.new_status_id = v_sent_id
    group by iu.invoice_id
  ),
  paid_events as (
    select
      iu.invoice_id,
      max(iu.created_at) as paid_at
    from public.invoices_updates iu
    where iu.new_status_id = v_paid_id
      and iu.created_at >= v_from
      and iu.created_at < v_to
    group by iu.invoice_id
  ),
  pay_lag as (
    select
      date_trunc('month', pe.paid_at at time zone v_tz)::date as m_start,
      round(avg(extract(epoch from (pe.paid_at - fs.sent_at)) / 86400.0)::numeric, 1) as avg_days
    from paid_events pe
    join first_sent fs on fs.invoice_id = pe.invoice_id
    where pe.paid_at >= fs.sent_at
    group by 1
  ),
  done_per_job as (
    select
      cju.cleaning_job_id,
      min(cju.created_at) as done_at
    from public.cleaning_job_updates cju
    where cju.new_status_id = v_done_id
    group by cju.cleaning_job_id
  ),
  invoice_done as (
    select
      icj.invoice_id,
      max(dj.done_at) as done_at
    from public.invoice_cleaning_jobs icj
    join done_per_job dj on dj.cleaning_job_id = icj.cleaning_job_id
    group by icj.invoice_id
  ),
  invoice_lag as (
    select
      date_trunc('month', fs.sent_at at time zone v_tz)::date as m_start,
      round(avg(extract(epoch from (fs.sent_at - idn.done_at)) / 86400.0)::numeric, 1) as avg_days
    from first_sent fs
    join invoice_done idn on idn.invoice_id = fs.invoice_id
    where fs.sent_at >= v_from
      and fs.sent_at < v_to
      and fs.sent_at >= idn.done_at
    group by 1
  )
  select
    m.m_start,
    pl.avg_days,
    il.avg_days
  from months m
  left join pay_lag pl on pl.m_start = m.m_start
  left join invoice_lag il on il.m_start = m.m_start
  order by m.m_start asc;
end;
$$;

revoke execute on function public.get_dashboard_days_to_pay_and_invoice(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_days_to_pay_and_invoice(date, date, text) to authenticated;

create function public.get_dashboard_payment_method_mix(
  p_date_from date,
  p_date_to   date
)
returns table (
  payment_method text,
  amount         numeric,
  payment_count  bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
begin
  perform public.dashboard_validate_range(p_date_from, p_date_to);

  return query
  select
    coalesce(nullif(trim(p.payment_method), ''), 'Unspecified') as payment_method,
    coalesce(sum(p.amount), 0)::numeric as amount,
    count(*)::bigint as payment_count
  from public.payments p
  where p.paid_on between p_date_from and p_date_to
  group by 1
  order by amount desc, payment_method asc;
end;
$$;

revoke execute on function public.get_dashboard_payment_method_mix(date, date) from public, anon;
grant  execute on function public.get_dashboard_payment_method_mix(date, date) to authenticated;

create function public.get_dashboard_lost_vs_saved_revenue(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  month_start   date,
  saved_revenue numeric,
  lost_revenue  numeric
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
  v_m_start      date        := date_trunc('month', p_date_from)::date;
  v_m_end        date        := date_trunc('month', p_date_to)::date;
begin
  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  cancels as (
    select
      date_trunc('month', u.created_at at time zone v_tz)::date as m_start,
      coalesce(sum(j.rate) filter (where j.rescheduled_to_job_id is not null), 0)::numeric as saved,
      coalesce(sum(j.rate) filter (where j.rescheduled_to_job_id is null), 0)::numeric as lost
    from public.cleaning_job_updates u
    join public.cleaning_jobs j on j.id = u.cleaning_job_id
    where u.new_status_id = v_cancelled_id
      and u.created_at >= v_from
      and u.created_at < v_to
      and j.cleaning_status_id = v_cancelled_id
    group by 1
  )
  select
    m.m_start,
    coalesce(c.saved, 0)::numeric,
    coalesce(c.lost, 0)::numeric
  from months m
  left join cancels c on c.m_start = m.m_start
  order by m.m_start asc;
end;
$$;

revoke execute on function public.get_dashboard_lost_vs_saved_revenue(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_lost_vs_saved_revenue(date, date, text) to authenticated;
