-- 0103_clients_and_company_cleaners_created_at: add created_at to clients and company_cleaners
-- (where it serves as the cleaner's started-working-at date for that company), expose created_at
-- and sorting on get_clients, and accept optional per-company start timestamps in cleaner RPCs.

-- 1. Columns.
alter table public.clients
  add column created_at timestamptz not null default now();

create index clients_created_at_idx on public.clients (created_at);

alter table public.company_cleaners
  add column created_at timestamptz not null default now();


-- 2. Timestamp parsing helper for optional started-working-at inputs.
create or replace function public.parse_timestamptz_param(p_value text, p_label text default 'Date')
returns timestamptz
language plpgsql
stable
set search_path = public
as $$
declare
  v_trimmed text := nullif(trim(coalesce(p_value, '')), '');
begin
  if v_trimmed is null then
    return null;
  end if;
  return v_trimmed::timestamptz;
exception
  when invalid_datetime_format or datetime_field_overflow then
    raise exception '% must be a valid timestamp', p_label using errcode = '22023';
end;
$$;

revoke execute on function public.parse_timestamptz_param(text, text) from public, anon;
grant  execute on function public.parse_timestamptz_param(text, text) to authenticated;


-- 3. Clients list RPC: return created_at and allow sorting by created_at.
drop function if exists public.get_clients(text, text, text, integer, integer, uuid[]);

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
        and strpos(lower(public.contact_search(c)), w) = 0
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

revoke execute on function public.get_clients(text, text, text, integer, integer, uuid[]) from public, anon;
grant  execute on function public.get_clients(text, text, text, integer, integer, uuid[]) to authenticated;


-- 4. Cleaner / company_cleaners RPCs: accept optional p_company_started_at jsonb map
-- ({ "<company_id>": "<timestamptz>" }). Existing rows keep created_at unless explicitly supplied.
drop function if exists public.create_and_assign_cleaners(text, text, text, uuid[], integer, date, date);

create function public.create_and_assign_cleaners(
  p_first_name         text,
  p_last_name          text,
  p_middle_name        text default null,
  p_company_ids        uuid[] default '{}',
  p_hours              integer default null,
  p_effective_from     date default null,
  p_effective_to       date default null,
  p_company_started_at jsonb default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cleaner_id uuid;
begin
  insert into public.cleaners (first_name, middle_name, last_name)
  values (p_first_name, p_middle_name, p_last_name)
  returning id into v_cleaner_id;

  if p_hours is null then
    raise exception 'Capacity hours are required' using errcode = '22004';
  end if;

  if p_company_started_at is not null then
    if jsonb_typeof(p_company_started_at) <> 'object' then
      raise exception 'Company start dates must be a JSON object' using errcode = '22023';
    end if;
    perform public.parse_timestamptz_param(kv.value, 'Started working at date')
      from jsonb_each_text(p_company_started_at) as kv;
  end if;

  insert into public.company_cleaners (cleaner_id, company_id, created_at)
  select
    v_cleaner_id,
    c.company_id,
    coalesce(
      public.parse_timestamptz_param(p_company_started_at ->> c.company_id::text, 'Started working at date'),
      now()
    )
  from (
    select distinct company_id
    from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id
  ) as c;

  perform public.set_cleaner_hours(
    v_cleaner_id,
    p_hours,
    coalesce(p_effective_from, current_date),
    p_effective_to
  );

  return v_cleaner_id;
end;
$$;

revoke execute on function public.create_and_assign_cleaners(text, text, text, uuid[], integer, date, date, jsonb) from public, anon;
grant  execute on function public.create_and_assign_cleaners(text, text, text, uuid[], integer, date, date, jsonb) to authenticated;


drop function if exists public.update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date);

create function public.update_cleaner_and_companies(
  p_cleaner_id         uuid,
  p_first_name         text,
  p_last_name          text,
  p_middle_name        text default null,
  p_company_ids        uuid[] default '{}',
  p_hours              integer default null,
  p_effective_from     date default null,
  p_effective_to       date default null,
  p_company_started_at jsonb default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.cleaners
     set first_name  = p_first_name,
         middle_name = p_middle_name,
         last_name   = p_last_name
   where id = p_cleaner_id;

  if not found then
    raise exception 'Cleaner % not found or not allowed to change', p_cleaner_id
      using errcode = '42501';
  end if;

  if p_company_started_at is not null then
    if jsonb_typeof(p_company_started_at) <> 'object' then
      raise exception 'Company start dates must be a JSON object' using errcode = '22023';
    end if;
    perform public.parse_timestamptz_param(kv.value, 'Started working at date')
      from jsonb_each_text(p_company_started_at) as kv;
  end if;

  delete from public.company_cleaners
   where cleaner_id = p_cleaner_id
     and company_id <> all (coalesce(p_company_ids, '{}'::uuid[]));

  insert into public.company_cleaners (cleaner_id, company_id, created_at)
  select
    p_cleaner_id,
    c.company_id,
    coalesce(
      public.parse_timestamptz_param(p_company_started_at ->> c.company_id::text, 'Started working at date'),
      now()
    )
  from (
    select distinct company_id
    from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id
  ) as c
  on conflict (cleaner_id, company_id) do update
    set created_at = excluded.created_at
    where p_company_started_at is not null
      and (p_company_started_at ? excluded.company_id::text)
      and nullif(trim(coalesce(p_company_started_at ->> excluded.company_id::text, '')), '') is not null;

  if p_hours is not null then
    perform public.set_cleaner_hours(
      p_cleaner_id,
      p_hours,
      coalesce(p_effective_from, current_date),
      p_effective_to
    );
  elsif p_effective_from is not null or p_effective_to is not null then
    raise exception 'Hours are required when an effective period is given' using errcode = '22004';
  elsif not exists (
    select 1 from public.cleaners_hours where cleaner_id = p_cleaner_id
  ) then
    raise exception 'Capacity hours are required' using errcode = '22004';
  end if;
end;
$$;

revoke execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date, jsonb) from public, anon;
grant  execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date, jsonb) to authenticated;


drop function if exists public.link_cleaner_companies(uuid, uuid[], integer, date, date);

create function public.link_cleaner_companies(
  p_cleaner_id         uuid,
  p_company_ids        uuid[],
  p_hours              integer default null,
  p_effective_from     date default null,
  p_effective_to       date default null,
  p_company_started_at jsonb default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if p_cleaner_id is null
     or p_company_ids is null
     or cardinality(p_company_ids) = 0
     or exists (select 1 from unnest(p_company_ids) as c where c is null) then
    raise exception 'A cleaner and at least one company are required' using errcode = '22004';
  end if;

  if not public.has_permission('company_cleaners', 'create') then
    raise exception 'You do not have permission to link cleaner companies' using errcode = '42501';
  end if;

  if p_hours is not null
     and (not public.has_permission('cleaners_hours', 'create')
          or not public.has_permission('cleaners_hours', 'update')
          or not public.has_permission('cleaners_hours', 'delete')) then
    raise exception 'You do not have permission to change cleaner hours' using errcode = '42501';
  end if;

  if p_company_started_at is not null then
    if jsonb_typeof(p_company_started_at) <> 'object' then
      raise exception 'Company start dates must be a JSON object' using errcode = '22023';
    end if;
    perform public.parse_timestamptz_param(kv.value, 'Started working at date')
      from jsonb_each_text(p_company_started_at) as kv;
  end if;

  -- Lock the parent cleaner row so concurrent hours updates for the same cleaner serialize. This
  -- runs after the explicit permission checks above: RLS hides the row from read-only callers.
  perform 1 from public.cleaners where id = p_cleaner_id for update;
  if not found then
    raise exception 'That cleaner no longer exists' using errcode = '23503';
  end if;

  insert into public.company_cleaners (cleaner_id, company_id, created_at)
  select
    p_cleaner_id,
    c.company_id,
    coalesce(
      public.parse_timestamptz_param(p_company_started_at ->> c.company_id::text, 'Started working at date'),
      now()
    )
  from (
    select distinct company_id
    from unnest(p_company_ids) as company_id
  ) as c
  on conflict (cleaner_id, company_id) do update
    set created_at = excluded.created_at
    where p_company_started_at is not null
      and (p_company_started_at ? excluded.company_id::text)
      and nullif(trim(coalesce(p_company_started_at ->> excluded.company_id::text, '')), '') is not null;

  if p_hours is not null then
    perform public.set_cleaner_hours(
      p_cleaner_id,
      p_hours,
      coalesce(p_effective_from, current_date),
      p_effective_to
    );
  elsif p_effective_from is not null or p_effective_to is not null then
    raise exception 'Hours are required when an effective period is given' using errcode = '22004';
  end if;
end;
$$;

revoke execute on function public.link_cleaner_companies(uuid, uuid[], integer, date, date, jsonb) from public, anon;
grant  execute on function public.link_cleaner_companies(uuid, uuid[], integer, date, date, jsonb) to authenticated;
