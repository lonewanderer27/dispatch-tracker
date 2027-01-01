-- 0112_performance_indexes_and_rpc_optimizations:
-- 1) Enable pg_trgm in extensions schema and add GIN trigram indexes for search-heavy columns,
--    plus a standalone GiST index on cleaners_hours(effective_period) and a partial Done index.
-- 2) Scope get_dashboard_days_to_pay_and_invoice CTEs to relevant invoice/job IDs instead of
--    scanning full update history.
-- 3) Replace per-row public.contact_search(c) invocation in get_clients with a short-circuiting
--    EXISTS subquery over public.contacts.

-- ============================================================================
-- 1. Extensions & Indexes
-- ============================================================================

create extension if not exists pg_trgm with schema extensions;

create index clients_name_trgm_idx
  on public.clients using gin (lower(name) extensions.gin_trgm_ops);

create index companies_name_trgm_idx
  on public.companies using gin (lower(name) extensions.gin_trgm_ops);

create index contacts_first_name_trgm_idx
  on public.contacts using gin (lower(first_name) extensions.gin_trgm_ops);

create index contacts_last_name_trgm_idx
  on public.contacts using gin (lower(last_name) extensions.gin_trgm_ops);

create index contacts_contact_no_trgm_idx
  on public.contacts using gin (lower(coalesce(contact_no, '')) extensions.gin_trgm_ops);

create index properties_address_trgm_idx
  on public.properties using gin (
    lower(address_line_1 || ' ' || coalesce(address_line_2, '') || ' ' || city || ' ' || province_state || ' ' || postal_code)
    extensions.gin_trgm_ops
  );

create index cleaning_feedbacks_feedback_trgm_idx
  on public.cleaning_feedbacks using gin (lower(coalesce(feedback, '')) extensions.gin_trgm_ops);

create index invoices_number_trgm_idx
  on public.invoices using gin (lower(invoice_number) extensions.gin_trgm_ops);

create index cleaners_hours_effective_period_idx
  on public.cleaners_hours using gist (effective_period);

create index cleaning_jobs_done_schedule_idx
  on public.cleaning_jobs (schedule desc, id asc)
  include (client_id, total_rate)
  where cleaning_status_id = '10000000-0000-0000-0000-000000000004';

-- ============================================================================
-- 2. Scope get_dashboard_days_to_pay_and_invoice history scans
-- ============================================================================

create or replace function public.get_dashboard_days_to_pay_and_invoice(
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
  sent_candidates as (
    select distinct iu.invoice_id
    from public.invoices_updates iu
    where iu.new_status_id = v_sent_id
      and iu.created_at >= v_from
      and iu.created_at < v_to
    union
    select pe.invoice_id from paid_events pe
  ),
  first_sent as (
    select
      iu.invoice_id,
      min(iu.created_at) as sent_at
    from public.invoices_updates iu
    where iu.new_status_id = v_sent_id
      and iu.invoice_id in (select sc.invoice_id from sent_candidates sc)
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
  sent_in_window as (
    select
      fs.invoice_id,
      fs.sent_at
    from first_sent fs
    where fs.sent_at >= v_from
      and fs.sent_at < v_to
  ),
  done_per_job as (
    select
      cju.cleaning_job_id,
      min(cju.created_at) as done_at
    from public.cleaning_job_updates cju
    where cju.new_status_id = v_done_id
      and cju.cleaning_job_id in (
        select icj.cleaning_job_id
        from public.invoice_cleaning_jobs icj
        where icj.invoice_id in (select siw.invoice_id from sent_in_window siw)
      )
    group by cju.cleaning_job_id
  ),
  invoice_done as (
    select
      icj.invoice_id,
      max(dj.done_at) as done_at
    from public.invoice_cleaning_jobs icj
    join done_per_job dj on dj.cleaning_job_id = icj.cleaning_job_id
    where icj.invoice_id in (select siw.invoice_id from sent_in_window siw)
    group by icj.invoice_id
  ),
  invoice_lag as (
    select
      date_trunc('month', siw.sent_at at time zone v_tz)::date as m_start,
      round(avg(extract(epoch from (siw.sent_at - idn.done_at)) / 86400.0)::numeric, 1) as avg_days
    from sent_in_window siw
    join invoice_done idn on idn.invoice_id = siw.invoice_id
    where siw.sent_at >= idn.done_at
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

-- ============================================================================
-- 3. Avoid per-row string_agg in get_clients search
-- ============================================================================

create or replace function public.get_clients(
  p_search      text    default null,
  p_sort_by     text    default 'name',
  p_sort_dir    text    default 'asc',
  p_page        integer default 1,
  p_page_size   integer default 10,
  p_company_ids uuid[]  default null
)
returns table (
  id                 uuid,
  name               text,
  company_id         uuid,
  company_name       text,
  company_color      text,
  preferred_cleaners jsonb,
  contacts           jsonb,
  created_at         timestamptz,
  total_count        bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_size   integer := least(greatest(coalesce(p_page_size, 10), 1), 100);
  v_offset integer := (greatest(coalesce(p_page, 1), 1) - 1) * v_size;
  v_words  text[] := array(
    select lower(w) from regexp_split_to_table(trim(coalesce(p_search, '')), '\s+') as w where w <> ''
  );
begin
  if p_sort_by is null or p_sort_by not in ('name', 'company', 'created_at') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;

  return query
  with filtered as (
    select c.id, c.name, c.company_id, c.created_at, co.name as company_name, co.color_motif as company_color
    from public.clients c
    join public.companies co on co.id = c.company_id
    where (p_company_ids is null or c.company_id = any(p_company_ids))
    and not exists (
      select 1
      from unnest(v_words) as w
      where strpos(lower(c.name), w) = 0
        and not exists (
          select 1
          from public.contacts ct
          where ct.client_id = c.id
            and strpos(lower(concat_ws(' ', ct.first_name, ct.last_name, ct.contact_no)), w) > 0
        )
    )
  ),
  ranked as (
    select
      f.id,
      count(*) over () as total_count,
      row_number() over (
        order by
          case when p_sort_by = 'name'       and p_sort_dir = 'asc'  then lower(f.name) end asc  nulls last,
          case when p_sort_by = 'name'       and p_sort_dir = 'desc' then lower(f.name) end desc nulls last,
          case when p_sort_by = 'company'    and p_sort_dir = 'asc'  then lower(f.company_name) end asc  nulls last,
          case when p_sort_by = 'company'    and p_sort_dir = 'desc' then lower(f.company_name) end desc nulls last,
          case when p_sort_by = 'created_at' and p_sort_dir = 'asc'  then f.created_at end asc  nulls last,
          case when p_sort_by = 'created_at' and p_sort_dir = 'desc' then f.created_at end desc nulls last,
          f.id
      ) as pos
    from filtered f
  )
  select
    f.id,
    f.name,
    f.company_id,
    f.company_name,
    f.company_color,
    (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'cleaner_id', pc.cleaner_id,
          'cleaners', jsonb_build_object(
            'id', cl.id,
            'first_name', cl.first_name,
            'middle_name', cl.middle_name,
            'last_name', cl.last_name
          )
        )
        order by cl.first_name, cl.last_name, cl.id
      ), '[]'::jsonb)
      from public.preferred_cleaners pc
      join public.cleaners cl on cl.id = pc.cleaner_id
      where pc.client_id = f.id
    ),
    (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', k.id,
          'first_name', k.first_name,
          'last_name', k.last_name,
          'contact_no', k.contact_no,
          'messenger_link', k.messenger_link,
          'whatsapp', k.whatsapp
        )
        order by k.last_name, k.first_name, k.id
      ), '[]'::jsonb)
      from public.contacts k
      where k.client_id = f.id
    ),
    f.created_at,
    r.total_count
  from ranked r
  join filtered f on f.id = r.id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;
