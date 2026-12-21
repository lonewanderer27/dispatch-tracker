-- 0085_profiles_company_id: which company each user profile works for.
-- Nullable so new sign-ups without a role/company still succeed. Only a Super Admin may set or
-- change company_id, via admin_update_profile (no direct column update grant for authenticated).

alter table public.profiles
  add column company_id uuid
    constraint profiles_company_id_fkey
    references public.companies (id) on delete set null;

create index profiles_company_id_idx
  on public.profiles (company_id);

drop function if exists public.admin_update_profile(uuid, text, uuid);

create function public.admin_update_profile(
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
  if not (select public.is_super_admin()) then
    raise exception 'only a Super Admin can update a user' using errcode = '42501';
  end if;

  if char_length(v_name) > 100 then
    raise exception 'display name must be 100 characters or fewer' using errcode = '22023';
  end if;

  -- A Super Admin cannot change their own role, so at least one Super Admin always exists.
  if p_user_id = (select auth.uid())
     and p_role_id is distinct from (select role_id from public.profiles where id = p_user_id) then
    raise exception 'a Super Admin cannot change their own role' using errcode = '22023';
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

revoke all on function public.admin_update_profile(uuid, text, uuid, uuid) from public, anon;
grant execute on function public.admin_update_profile(uuid, text, uuid, uuid) to authenticated;
