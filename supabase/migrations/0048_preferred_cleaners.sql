-- 0048_preferred_cleaners: the cleaners each client prefers (T3C-B17).

create table public.preferred_cleaners (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.clients (id) on delete cascade,
  cleaner_id uuid not null references public.cleaners (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint preferred_cleaners_pair_key unique (client_id, cleaner_id)
);

-- The pair constraint already indexes client_id first; this one serves "which clients prefer this cleaner".
create index preferred_cleaners_cleaner_id_idx on public.preferred_cleaners (cleaner_id);


-- RLS on, deny by default. Anon gets nothing; authenticated gets what is granted below.
alter table public.preferred_cleaners enable row level security;

revoke all on public.preferred_cleaners from anon, authenticated;
grant select, insert, update, delete on public.preferred_cleaners to authenticated;

-- Access comes from app_permissions: one policy per action.
create policy preferred_cleaners_select
  on public.preferred_cleaners for select to authenticated
  using ((select public.has_permission('preferred_cleaners', 'read')));

create policy preferred_cleaners_insert
  on public.preferred_cleaners for insert to authenticated
  with check ((select public.has_permission('preferred_cleaners', 'create')));

create policy preferred_cleaners_update
  on public.preferred_cleaners for update to authenticated
  using ((select public.has_permission('preferred_cleaners', 'update')))
  with check ((select public.has_permission('preferred_cleaners', 'update')));

create policy preferred_cleaners_delete
  on public.preferred_cleaners for delete to authenticated
  using ((select public.has_permission('preferred_cleaners', 'delete')));

-- Permission matrix for this table: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'preferred_cleaners', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'preferred_cleaners', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'preferred_cleaners', true, true,  true,  true);
