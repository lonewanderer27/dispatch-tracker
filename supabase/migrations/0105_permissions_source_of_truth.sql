-- 0105_permissions_source_of_truth: make app_permissions the single source of truth for
-- profiles administration, expose get_my_permissions() for the web client, and drop the
-- hardcoded role-ID helpers is_admin() and is_super_admin().

-- 1. Align app_permissions for 'profiles' with user-management access.
-- Own-profile read/update (display_name, preferred_time_zone, preferred_theme) continues to be
-- enforced for every signed-in user via profiles_select_own and profiles_update_own.
update public.app_permissions
set "read"   = (role_id = '30000000-0000-0000-0000-000000000003'),
    "create" = false,
    "update" = (role_id = '30000000-0000-0000-0000-000000000003'),
    "delete" = false
where resource = 'profiles';

-- 2. Replace profiles_admin_select so reading all profiles comes from app_permissions.
drop policy profiles_admin_select on public.profiles;

create policy profiles_admin_select
  on public.profiles for select to authenticated
  using ((select public.has_permission('profiles', 'read')));

-- 3. Refactor admin_update_profile to check has_permission('profiles', 'update') instead of is_super_admin().
create or replace function public.admin_update_profile(
  p_user_id      uuid,
  p_display_name text,
  p_role_id      uuid,
  p_company_id   uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := coalesce(trim(p_display_name), '');
begin
  if not (select public.has_permission('profiles', 'update')) then
    raise exception 'you do not have permission to update a user' using errcode = '42501';
  end if;

  if char_length(v_name) > 100 then
    raise exception 'display name must be 100 characters or fewer' using errcode = '22023';
  end if;

  -- A user cannot change their own role, so at least one role administrator always remains.
  if p_user_id = (select auth.uid())
     and p_role_id is distinct from (select role_id from public.profiles where id = p_user_id) then
    raise exception 'you cannot change your own role' using errcode = '22023';
  end if;

  update public.profiles
  set display_name = v_name,
      role_id = p_role_id,
      company_id = p_company_id
  where id = p_user_id;

  if not found then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
end;
$$;

-- 4. Return the caller's resource permissions from app_permissions for UI access control.
create function public.get_my_permissions()
returns table (
  resource text,
  "read"   boolean,
  "create" boolean,
  "update" boolean,
  "delete" boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select ap.resource, ap."read", ap."create", ap."update", ap."delete"
  from public.profiles p
  join public.app_permissions ap on ap.role_id = p.role_id
  where p.id = (select auth.uid())
  order by ap.resource;
$$;

revoke all on function public.get_my_permissions() from public, anon;
grant execute on function public.get_my_permissions() to authenticated;

-- 5. Drop hardcoded role-ID helpers now that no policy or function uses them.
drop function if exists public.is_admin();
drop function if exists public.is_super_admin();
