-- 0053_invoice_statuses: the life-cycle statuses of an invoice.

create table public.invoice_statuses (
  id   uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  constraint invoice_statuses_name_key unique (name)
);


-- RLS on, deny by default. Anon gets nothing; authenticated gets what is granted below.
alter table public.invoice_statuses enable row level security;

revoke all on public.invoice_statuses from anon, authenticated;
grant select, insert, update, delete on public.invoice_statuses to authenticated;

-- Access comes from app_permissions: one policy per action.
create policy invoice_statuses_select
  on public.invoice_statuses for select to authenticated
  using ((select public.has_permission('invoice_statuses', 'read')));

create policy invoice_statuses_insert
  on public.invoice_statuses for insert to authenticated
  with check ((select public.has_permission('invoice_statuses', 'create')));

create policy invoice_statuses_update
  on public.invoice_statuses for update to authenticated
  using ((select public.has_permission('invoice_statuses', 'update')))
  with check ((select public.has_permission('invoice_statuses', 'update')));

create policy invoice_statuses_delete
  on public.invoice_statuses for delete to authenticated
  using ((select public.has_permission('invoice_statuses', 'delete')));

-- Permission matrix for this table: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoice_statuses', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'invoice_statuses', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoice_statuses', true, true,  true,  true);
