-- 0083_company_subcontractors: replace single-parent companies.works_for_company_id with a
-- many-to-many join table company_subcontractors so one subcontractor can work for multiple parent
-- companies (e.g. The Tidy Team works for Maids in Pink and Diamond MIP), while keeping a strict
-- one-level hierarchy (no company both works for another company and has subcontractors).

-- 1. Join table: company_id hires subcontractor_id (subcontractor_id works for company_id).
create table public.company_subcontractors (
  company_id       uuid not null references public.companies (id) on delete restrict,
  subcontractor_id uuid not null references public.companies (id) on delete cascade,
  primary key (company_id, subcontractor_id),
  constraint company_subcontractors_not_self check (company_id <> subcontractor_id)
);

create index company_subcontractors_subcontractor_id_idx
  on public.company_subcontractors (subcontractor_id);

-- Enforce one-level hierarchy at the table level even for direct SQL/PostgREST writes:
-- a company with parents cannot have subcontractors, and a company with subcontractors cannot
-- have parents.
create or replace function public.company_subcontractors_check_no_chain()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.company_subcontractors
     where subcontractor_id = new.company_id
  ) then
    raise exception 'A company that works for another company cannot have subcontractors'
      using errcode = '23514';
  end if;

  if exists (
    select 1 from public.company_subcontractors
     where company_id = new.subcontractor_id
  ) then
    raise exception 'A company in this list has subcontractors of its own'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger company_subcontractors_enforce_no_chain
  before insert or update on public.company_subcontractors
  for each row execute function public.company_subcontractors_check_no_chain();

-- 2. RLS, explicit grants, and app_permissions (Admin & Super Admin read/write; User reads).
alter table public.company_subcontractors enable row level security;

revoke all on public.company_subcontractors from anon, authenticated;
grant select, insert, update, delete on public.company_subcontractors to authenticated;

create policy company_subcontractors_select
  on public.company_subcontractors for select to authenticated
  using ((select public.has_permission('company_subcontractors', 'read')));

create policy company_subcontractors_insert
  on public.company_subcontractors for insert to authenticated
  with check ((select public.has_permission('company_subcontractors', 'create')));

create policy company_subcontractors_update
  on public.company_subcontractors for update to authenticated
  using ((select public.has_permission('company_subcontractors', 'update')))
  with check ((select public.has_permission('company_subcontractors', 'update')));

create policy company_subcontractors_delete
  on public.company_subcontractors for delete to authenticated
  using ((select public.has_permission('company_subcontractors', 'delete')));

insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'company_subcontractors', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'company_subcontractors', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'company_subcontractors', true, true,  true,  true);

-- 3. Migrate any existing single-parent links, then drop the old column.
insert into public.company_subcontractors (company_id, subcontractor_id)
select works_for_company_id, id
  from public.companies
 where works_for_company_id is not null
on conflict (company_id, subcontractor_id) do nothing;

drop index if exists public.companies_works_for_company_id_idx;

alter table public.companies
  drop constraint if exists companies_not_own_subcontractor,
  drop constraint if exists companies_works_for_company_id_fkey,
  drop column if exists works_for_company_id;

-- 4. Update assign_subcontractor_company: sets the full list of subcontractors for a parent.
-- A subcontractor may work for multiple parent companies, but cannot have subcontractors of its own,
-- and the parent cannot work for another company.
create or replace function public.assign_subcontractor_company(
  p_parent_company_id uuid,
  p_child_company_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_children uuid[];
  v_found    integer;
begin
  if not public.has_permission('companies', 'update') then
    raise exception 'You do not have permission to change companies' using errcode = '42501';
  end if;

  if p_parent_company_id is null
     or p_child_company_ids is null
     or exists (select 1 from unnest(p_child_company_ids) as c where c is null) then
    raise exception 'A company and a list of subcontractors are required' using errcode = '22004';
  end if;

  v_children := array(select distinct c from unnest(p_child_company_ids) as c);

  if p_parent_company_id = any (v_children) then
    raise exception 'A company cannot be its own subcontractor' using errcode = '23514';
  end if;

  perform 1
    from public.companies
   where id = p_parent_company_id
      or id = any (v_children)
   order by id
     for update;

  if not exists (select 1 from public.companies where id = p_parent_company_id) then
    raise exception 'That company no longer exists' using errcode = '23503';
  end if;

  select count(*) into v_found from public.companies where id = any (v_children);
  if v_found <> coalesce(cardinality(v_children), 0) then
    raise exception 'One of the subcontractors no longer exists' using errcode = '23503';
  end if;

  if coalesce(cardinality(v_children), 0) > 0 then
    if exists (
      select 1 from public.company_subcontractors where subcontractor_id = p_parent_company_id
    ) then
      raise exception 'A company that works for another company cannot have subcontractors'
        using errcode = '23514';
    end if;
    if exists (
      select 1 from public.company_subcontractors where company_id = any (v_children)
    ) then
      raise exception 'A company in this list has subcontractors of its own'
        using errcode = '23514';
    end if;
  end if;

  delete from public.company_subcontractors
   where company_id = p_parent_company_id
     and not (subcontractor_id = any (v_children));

  insert into public.company_subcontractors (company_id, subcontractor_id)
  select p_parent_company_id, c
    from unnest(v_children) as c
  on conflict (company_id, subcontractor_id) do nothing;
end;
$$;

revoke execute on function public.assign_subcontractor_company(uuid, uuid[]) from public, anon;
grant  execute on function public.assign_subcontractor_company(uuid, uuid[]) to authenticated;

-- 5. Symmetric RPC: sets the full list of parent companies that p_company_id works for.
create or replace function public.assign_works_for_companies(
  p_company_id        uuid,
  p_parent_company_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_parents uuid[];
  v_found   integer;
begin
  if not public.has_permission('companies', 'update') then
    raise exception 'You do not have permission to change companies' using errcode = '42501';
  end if;

  if p_company_id is null
     or p_parent_company_ids is null
     or exists (select 1 from unnest(p_parent_company_ids) as p where p is null) then
    raise exception 'A company and a list of parent companies are required' using errcode = '22004';
  end if;

  v_parents := array(select distinct p from unnest(p_parent_company_ids) as p);

  if p_company_id = any (v_parents) then
    raise exception 'A company cannot work for itself' using errcode = '23514';
  end if;

  perform 1
    from public.companies
   where id = p_company_id
      or id = any (v_parents)
   order by id
     for update;

  if not exists (select 1 from public.companies where id = p_company_id) then
    raise exception 'That company no longer exists' using errcode = '23503';
  end if;

  select count(*) into v_found from public.companies where id = any (v_parents);
  if v_found <> coalesce(cardinality(v_parents), 0) then
    raise exception 'One of the parent companies no longer exists' using errcode = '23503';
  end if;

  if coalesce(cardinality(v_parents), 0) > 0 then
    if exists (
      select 1 from public.company_subcontractors where company_id = p_company_id
    ) then
      raise exception 'A company with subcontractors cannot work for another company'
        using errcode = '23514';
    end if;
    if exists (
      select 1 from public.company_subcontractors where subcontractor_id = any (v_parents)
    ) then
      raise exception 'A company in this list works for another company'
        using errcode = '23514';
    end if;
  end if;

  delete from public.company_subcontractors
   where subcontractor_id = p_company_id
     and not (company_id = any (v_parents));

  insert into public.company_subcontractors (company_id, subcontractor_id)
  select p, p_company_id
    from unnest(v_parents) as p
  on conflict (company_id, subcontractor_id) do nothing;
end;
$$;

revoke execute on function public.assign_works_for_companies(uuid, uuid[]) from public, anon;
grant  execute on function public.assign_works_for_companies(uuid, uuid[]) to authenticated;

-- 6. Update save_company: replace p_works_for_company_id uuid with p_works_for_company_ids uuid[].
drop function if exists public.save_company(
  uuid, text, text, uuid, text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[]
);

create function public.save_company(
  p_company_id            uuid default null,
  p_name                  text default null,
  p_color_motif           text default null,
  p_works_for_company_ids uuid[] default null,
  p_email                 text default null,
  p_contact_no            text default null,
  p_messenger_link        text default null,
  p_whatsapp              text default null,
  p_invoice_email         text default null,
  p_gst_percent           numeric default null,
  p_address_line_1        text default null,
  p_address_line_2        text default null,
  p_city                  text default null,
  p_province_state        text default null,
  p_postal_code           text default null,
  p_country_code          text default null,
  p_subcontractor_ids     uuid[] default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_company_id uuid;
begin
  if nullif(btrim(p_name), '') is null then
    raise exception 'A name is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_email), '') is null then
    raise exception 'An email is required' using errcode = '22004';
  end if;
  if coalesce(cardinality(p_works_for_company_ids), 0) > 0
     and coalesce(cardinality(p_subcontractor_ids), 0) > 0 then
    raise exception 'A company cannot both work for another company and have subcontractors'
      using errcode = '23514';
  end if;

  if p_company_id is null then
    if not public.has_permission('companies', 'create') then
      raise exception 'You do not have permission to add companies' using errcode = '42501';
    end if;

    insert into public.companies (name, color_motif, email, contact_no, messenger_link, whatsapp)
    values (btrim(p_name), p_color_motif, btrim(p_email),
            nullif(btrim(p_contact_no), ''), nullif(btrim(p_messenger_link), ''), nullif(btrim(p_whatsapp), ''))
    returning id into v_company_id;
  else
    if not public.has_permission('companies', 'update') then
      raise exception 'You do not have permission to change companies' using errcode = '42501';
    end if;

    update public.companies
       set name           = btrim(p_name),
           color_motif    = p_color_motif,
           email          = btrim(p_email),
           contact_no     = nullif(btrim(p_contact_no), ''),
           messenger_link = nullif(btrim(p_messenger_link), ''),
           whatsapp       = nullif(btrim(p_whatsapp), '')
     where id = p_company_id;

    if not found then
      raise exception 'That company no longer exists' using errcode = '23503';
    end if;
    v_company_id := p_company_id;
  end if;

  perform public.save_company_billing_details(
    v_company_id,
    p_invoice_email, p_gst_percent,
    p_address_line_1, p_address_line_2, p_city, p_province_state, p_postal_code, p_country_code
  );

  -- Clear empty arrays first so switching roles (parent <-> subcontractor) in one call succeeds.
  if p_works_for_company_ids is not null and cardinality(p_works_for_company_ids) = 0 then
    perform public.assign_works_for_companies(v_company_id, p_works_for_company_ids);
  end if;
  if p_subcontractor_ids is not null and cardinality(p_subcontractor_ids) = 0 then
    perform public.assign_subcontractor_company(v_company_id, p_subcontractor_ids);
  end if;
  if p_works_for_company_ids is not null and cardinality(p_works_for_company_ids) > 0 then
    perform public.assign_works_for_companies(v_company_id, p_works_for_company_ids);
  end if;
  if p_subcontractor_ids is not null and cardinality(p_subcontractor_ids) > 0 then
    perform public.assign_subcontractor_company(v_company_id, p_subcontractor_ids);
  end if;

  return v_company_id;
end;
$$;

revoke execute on function public.save_company(
  uuid, text, text, uuid[], text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[]
) from public, anon;
grant execute on function public.save_company(
  uuid, text, text, uuid[], text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[]
) to authenticated;
