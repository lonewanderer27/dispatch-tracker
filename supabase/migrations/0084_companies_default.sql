-- 0084_companies_default: mark at most one company as the default issuer when a user profile has
-- no company_id set. Sets The Tidy Team to true and all other companies to false, enforces the
-- single-default rule in a trigger and partial unique index, and provides set_default_company(uuid)
-- so the Companies page can switch the default company atomically.

alter table public.companies
  add column "default" boolean not null default false;

create or replace function public.companies_check_single_default()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new."default" and exists (
    select 1
      from public.companies
     where "default"
       and id is distinct from new.id
  ) then
    raise exception 'Only one company can be the default' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger companies_enforce_single_default
  before insert or update of "default" on public.companies
  for each row execute function public.companies_check_single_default();

update public.companies
   set "default" = (name = 'The Tidy Team');

create unique index companies_single_default_idx
  on public.companies ("default")
  where "default";

create or replace function public.set_default_company(
  p_company_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('companies', 'update') then
    raise exception 'You do not have permission to change companies' using errcode = '42501';
  end if;

  if p_company_id is null then
    raise exception 'A company is required' using errcode = '22004';
  end if;

  perform 1 from public.companies order by id for update;

  if not exists (select 1 from public.companies where id = p_company_id) then
    raise exception 'That company no longer exists' using errcode = '23503';
  end if;

  update public.companies
     set "default" = false
   where "default"
     and id <> p_company_id;

  update public.companies
     set "default" = true
   where id = p_company_id
     and not "default";
end;
$$;

revoke execute on function public.set_default_company(uuid) from public, anon;
grant  execute on function public.set_default_company(uuid) to authenticated;
