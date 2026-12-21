-- 0086_cleaners_hours: allotted capacity hours per cleaner over effective date ranges, plus atomic
-- RPCs to record or change capacity hours without overlapping periods (from the list modal as well
-- as CleanerCreate, CleanerEdit, and CompanyCleanerCreate).

-- btree_gist provides gist_uuid_ops for the per-cleaner non-overlapping daterange exclusion constraint.
create extension if not exists btree_gist with schema extensions;

create table public.cleaners_hours (
  id               uuid primary key default gen_random_uuid(),
  cleaner_id       uuid not null references public.cleaners (id) on delete cascade,
  hours            integer not null check (hours >= 0),
  effective_period daterange not null check (not isempty(effective_period)),
  constraint cleaners_hours_no_overlap
    exclude using gist (cleaner_id extensions.gist_uuid_ops with =, effective_period with &&)
);

create index cleaners_hours_cleaner_id_idx on public.cleaners_hours (cleaner_id);

-- RLS on, deny by default. Anon gets nothing; authenticated gets what is granted below.
alter table public.cleaners_hours enable row level security;

revoke all on public.cleaners_hours from anon, authenticated;
grant select, insert, update, delete on public.cleaners_hours to authenticated;

-- Access comes from app_permissions: one policy per action.
create policy cleaners_hours_select
  on public.cleaners_hours for select to authenticated
  using ((select public.has_permission('cleaners_hours', 'read')));

create policy cleaners_hours_insert
  on public.cleaners_hours for insert to authenticated
  with check ((select public.has_permission('cleaners_hours', 'create')));

create policy cleaners_hours_update
  on public.cleaners_hours for update to authenticated
  using ((select public.has_permission('cleaners_hours', 'update')))
  with check ((select public.has_permission('cleaners_hours', 'update')));

create policy cleaners_hours_delete
  on public.cleaners_hours for delete to authenticated
  using ((select public.has_permission('cleaners_hours', 'delete')));

-- Permission matrix for this table: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'cleaners_hours', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'cleaners_hours', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'cleaners_hours', true, true,  true,  true);

-- Atomically sets a cleaner's capacity hours for [p_effective_from, p_effective_to] (inclusive on
-- both ends; when p_effective_to is null, the period is ongoing: [p_effective_from,)).
-- Any existing rows for that cleaner that overlap the new period are trimmed or split around it so
-- history and future periods outside the new range remain intact without violating no-overlap.
create or replace function public.set_cleaner_hours(
  p_cleaner_id     uuid,
  p_hours          integer,
  p_effective_from date,
  p_effective_to   date default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_period daterange;
  v_row    record;
  v_id     uuid;
begin
  if not public.has_permission('cleaners_hours', 'create')
     or not public.has_permission('cleaners_hours', 'update')
     or not public.has_permission('cleaners_hours', 'delete') then
    raise exception 'You do not have permission to change cleaner hours' using errcode = '42501';
  end if;

  if p_cleaner_id is null then
    raise exception 'A cleaner is required' using errcode = '22004';
  end if;

  if p_hours is null or p_hours < 0 then
    raise exception 'Hours must be zero or greater' using errcode = '22023';
  end if;

  if p_effective_from is null then
    raise exception 'An effective start date is required' using errcode = '22004';
  end if;

  if p_effective_to is not null and p_effective_to < p_effective_from then
    raise exception 'Effective end date cannot be before the start date' using errcode = '22023';
  end if;

  -- Lock the parent cleaner row to serialize concurrent capacity updates for the same cleaner.
  perform 1 from public.cleaners where id = p_cleaner_id for update;
  if not found then
    raise exception 'That cleaner no longer exists' using errcode = '23503';
  end if;

  v_period := case
    when p_effective_to is null then daterange(p_effective_from, null, '[)')
    else daterange(p_effective_from, p_effective_to, '[]')
  end;

  for v_row in
    delete from public.cleaners_hours
     where cleaner_id = p_cleaner_id
       and effective_period && v_period
    returning hours, effective_period
  loop
    if lower_inf(v_row.effective_period)
       or lower(v_row.effective_period) < lower(v_period) then
      insert into public.cleaners_hours (cleaner_id, hours, effective_period)
      values (
        p_cleaner_id,
        v_row.hours,
        daterange(lower(v_row.effective_period), lower(v_period), '[)')
      );
    end if;

    if not upper_inf(v_period)
       and (upper_inf(v_row.effective_period)
            or upper(v_row.effective_period) > upper(v_period)) then
      insert into public.cleaners_hours (cleaner_id, hours, effective_period)
      values (
        p_cleaner_id,
        v_row.hours,
        daterange(upper(v_period), upper(v_row.effective_period), '[)')
      );
    end if;
  end loop;

  insert into public.cleaners_hours (cleaner_id, hours, effective_period)
  values (p_cleaner_id, p_hours, v_period)
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.set_cleaner_hours(uuid, integer, date, date) from public, anon;
grant  execute on function public.set_cleaner_hours(uuid, integer, date, date) to authenticated;

-- Extend create_and_assign_cleaners with optional initial capacity hours.
drop function if exists public.create_and_assign_cleaners(text, text, text, uuid[]);

create function public.create_and_assign_cleaners(
  p_first_name     text,
  p_last_name      text,
  p_middle_name    text default null,
  p_company_ids    uuid[] default '{}',
  p_hours          integer default null,
  p_effective_from date default null,
  p_effective_to   date default null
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

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct v_cleaner_id, company_id
  from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id;

  if p_hours is not null then
    perform public.set_cleaner_hours(
      v_cleaner_id,
      p_hours,
      coalesce(p_effective_from, current_date),
      p_effective_to
    );
  elsif p_effective_from is not null or p_effective_to is not null then
    raise exception 'Hours are required when an effective period is given' using errcode = '22004';
  end if;

  return v_cleaner_id;
end;
$$;

revoke execute on function public.create_and_assign_cleaners(text, text, text, uuid[], integer, date, date) from public, anon;
grant  execute on function public.create_and_assign_cleaners(text, text, text, uuid[], integer, date, date) to authenticated;

-- Extend update_cleaner_and_companies with optional capacity hours update.
drop function if exists public.update_cleaner_and_companies(uuid, text, text, text, uuid[]);

create function public.update_cleaner_and_companies(
  p_cleaner_id     uuid,
  p_first_name     text,
  p_last_name      text,
  p_middle_name    text default null,
  p_company_ids    uuid[] default '{}',
  p_hours          integer default null,
  p_effective_from date default null,
  p_effective_to   date default null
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

  delete from public.company_cleaners
   where cleaner_id = p_cleaner_id
     and company_id <> all (coalesce(p_company_ids, '{}'::uuid[]));

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct p_cleaner_id, company_id
  from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id
  on conflict (cleaner_id, company_id) do nothing;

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

revoke execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date) from public, anon;
grant  execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date) to authenticated;

-- Atomically link a cleaner to one or more companies and optionally set capacity hours.
create or replace function public.link_cleaner_companies(
  p_cleaner_id     uuid,
  p_company_ids    uuid[],
  p_hours          integer default null,
  p_effective_from date default null,
  p_effective_to   date default null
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

  -- Lock the parent cleaner row so concurrent hours updates for the same cleaner serialize. This
  -- runs after the explicit permission checks above: RLS hides the row from read-only callers.
  perform 1 from public.cleaners where id = p_cleaner_id for update;
  if not found then
    raise exception 'That cleaner no longer exists' using errcode = '23503';
  end if;

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct p_cleaner_id, company_id
    from unnest(p_company_ids) as company_id
  on conflict (cleaner_id, company_id) do nothing;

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

revoke execute on function public.link_cleaner_companies(uuid, uuid[], integer, date, date) from public, anon;
grant  execute on function public.link_cleaner_companies(uuid, uuid[], integer, date, date) to authenticated;
