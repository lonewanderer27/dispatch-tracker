-- 0088_require_cleaner_hours: require capacity hours when creating a cleaner, and when
-- updating a cleaner who does not yet have any cleaners_hours row.

create or replace function public.create_and_assign_cleaners(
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

  if p_hours is null then
    raise exception 'Capacity hours are required' using errcode = '22004';
  end if;

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct v_cleaner_id, company_id
  from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id;

  perform public.set_cleaner_hours(
    v_cleaner_id,
    p_hours,
    coalesce(p_effective_from, current_date),
    p_effective_to
  );

  return v_cleaner_id;
end;
$$;

create or replace function public.update_cleaner_and_companies(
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
  elsif not exists (
    select 1 from public.cleaners_hours where cleaner_id = p_cleaner_id
  ) then
    raise exception 'Capacity hours are required' using errcode = '22004';
  end if;
end;
$$;
