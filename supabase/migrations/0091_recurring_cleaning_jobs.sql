-- 0091_recurring_cleaning_jobs: recurrence cadences (with color_motif) and per-job recurrence links.

create table public.recurring_types (
  id          uuid primary key default gen_random_uuid(),
  code        text not null check (char_length(trim(code)) > 0),
  name        text not null check (char_length(trim(name)) > 0),
  color_motif text not null default 'default'
    constraint recurring_types_color_motif_valid
    check (color_motif = any (public.color_motifs())),
  sort_order  integer not null,
  constraint recurring_types_code_key unique (code),
  constraint recurring_types_name_key unique (name)
);

-- Fixed ids, codes and motif colours: both local and hosted environments rely on them.
insert into public.recurring_types (id, code, name, color_motif, sort_order) values
  ('40000000-0000-0000-0000-000000000001', 'recurring', 'Recurring', 'gold',     1),
  ('40000000-0000-0000-0000-000000000002', 'weekly',    'Weekly',    'cyan',     2),
  ('40000000-0000-0000-0000-000000000003', 'bi_weekly', 'Bi-Weekly', 'geekblue', 3),
  ('40000000-0000-0000-0000-000000000004', 'monthly',   'Monthly',   'purple',   4)
on conflict (id) do update
  set code        = excluded.code,
      name        = excluded.name,
      color_motif = excluded.color_motif,
      sort_order  = excluded.sort_order;

alter table public.recurring_types enable row level security;

revoke all on public.recurring_types from anon, authenticated;
grant select, insert, update, delete on public.recurring_types to authenticated;

create policy recurring_types_select
  on public.recurring_types for select to authenticated
  using ((select public.has_permission('recurring_types', 'read')));

create policy recurring_types_insert
  on public.recurring_types for insert to authenticated
  with check ((select public.has_permission('recurring_types', 'create')));

create policy recurring_types_update
  on public.recurring_types for update to authenticated
  using ((select public.has_permission('recurring_types', 'update')))
  with check ((select public.has_permission('recurring_types', 'update')));

create policy recurring_types_delete
  on public.recurring_types for delete to authenticated
  using ((select public.has_permission('recurring_types', 'delete')));

insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'recurring_types', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'recurring_types', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'recurring_types', true, true,  true,  true);

create table public.recurring_cleaning_jobs (
  id                   uuid primary key default gen_random_uuid(),
  cleaning_job_id      uuid not null references public.cleaning_jobs (id) on delete cascade,
  series_id            uuid not null default gen_random_uuid(),
  recurring_type_id    uuid not null references public.recurring_types (id),
  effective_period     daterange null check (effective_period is null or not isempty(effective_period)),
  next_cleaning_job_id uuid null references public.cleaning_jobs (id) on delete set null,
  created_at           timestamptz not null default now(),
  constraint recurring_cleaning_jobs_cleaning_job_id_key unique (cleaning_job_id),
  constraint recurring_cleaning_jobs_not_self
    check (next_cleaning_job_id is null or next_cleaning_job_id <> cleaning_job_id)
);

create index recurring_cleaning_jobs_series_id_idx on public.recurring_cleaning_jobs (series_id);
create index recurring_cleaning_jobs_type_id_idx on public.recurring_cleaning_jobs (recurring_type_id);
create index recurring_cleaning_jobs_next_job_id_idx on public.recurring_cleaning_jobs (next_cleaning_job_id);

alter table public.recurring_cleaning_jobs enable row level security;

revoke all on public.recurring_cleaning_jobs from anon, authenticated;
grant select, insert, update, delete on public.recurring_cleaning_jobs to authenticated;

create policy recurring_cleaning_jobs_select
  on public.recurring_cleaning_jobs for select to authenticated
  using ((select public.has_permission('recurring_cleaning_jobs', 'read')));

create policy recurring_cleaning_jobs_insert
  on public.recurring_cleaning_jobs for insert to authenticated
  with check ((select public.has_permission('recurring_cleaning_jobs', 'create')));

create policy recurring_cleaning_jobs_update
  on public.recurring_cleaning_jobs for update to authenticated
  using ((select public.has_permission('recurring_cleaning_jobs', 'update')))
  with check ((select public.has_permission('recurring_cleaning_jobs', 'update')));

create policy recurring_cleaning_jobs_delete
  on public.recurring_cleaning_jobs for delete to authenticated
  using ((select public.has_permission('recurring_cleaning_jobs', 'delete')));

insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'recurring_cleaning_jobs', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'recurring_cleaning_jobs', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'recurring_cleaning_jobs', true, true,  true,  true);
