-- 0102_profiles_updated_at_and_display_name_check: track profiles.updated_at automatically via
-- a before-update trigger and enforce the 100-character limit on profiles.display_name at the table level.

alter table public.profiles
  add column updated_at timestamptz not null default now();

-- Backfill existing profiles before attaching the trigger so updated_at matches created_at until edited.
update public.profiles
set updated_at = created_at;

alter table public.profiles
  add constraint profiles_display_name_length
  check (char_length(display_name) <= 100);

create function public.profiles_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.profiles_set_updated_at();
