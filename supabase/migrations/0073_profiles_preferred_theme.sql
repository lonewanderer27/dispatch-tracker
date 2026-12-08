-- 0073_profiles_preferred_theme: the colour theme each user sees the app in.
-- 'auto' follows the device (light or dark); 'light' and 'dark' override it.

alter table public.profiles
  add column preferred_theme text not null default 'auto'
    constraint profiles_preferred_theme_valid
    check (preferred_theme in ('auto', 'light', 'dark'));

-- Users may change their own value (the existing profiles_update_own policy limits them to their
-- own row). They still cannot write role_id.
grant update (preferred_theme) on public.profiles to authenticated;
