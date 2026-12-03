-- 0055_invoice_templates: per-company invoice template (one HTML page, CSS inside) and its asset bucket.

create table public.invoice_templates (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies (id),
  -- The whole template: one HTML page with its CSS in a <style> block. Images and fonts it uses are
  -- files in the 'invoice-assets' bucket, in a folder named by the company's id.
  template      text not null check (char_length(trim(template)) > 0),
  -- True while the template is still being edited; a template is approved by setting this to false.
  draft         boolean not null default true,
  -- Version number of this company's template, 1 for the first.
  version       integer not null default 1 check (version >= 1),
  -- Set by backend code once an invoice uses this template: the template is final, so make a new version
  -- instead of editing it. A draft cannot be locked; a locked row cannot be changed (trigger below).
  locked        boolean not null default false,
  constraint invoice_templates_company_id_version_key unique (company_id, version),
  constraint invoice_templates_locked_not_draft check (not (locked and draft))
);

-- A locked template is final: it cannot be updated, unlocked or deleted, by any role. Add a new version instead.
create function public.invoice_templates_block_locked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.locked then
    raise exception 'invoice template % is locked and cannot be changed or deleted', old.id
      using errcode = 'restrict_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger invoice_templates_block_locked
  before update or delete on public.invoice_templates
  for each row execute function public.invoice_templates_block_locked();


-- RLS on, deny by default. Anon gets nothing; authenticated gets what is granted below.
alter table public.invoice_templates enable row level security;

revoke all on public.invoice_templates from anon, authenticated;
grant select, insert, update, delete on public.invoice_templates to authenticated;

-- Access comes from app_permissions: one policy per action.
create policy invoice_templates_select
  on public.invoice_templates for select to authenticated
  using ((select public.has_permission('invoice_templates', 'read')));

create policy invoice_templates_insert
  on public.invoice_templates for insert to authenticated
  with check ((select public.has_permission('invoice_templates', 'create')));

create policy invoice_templates_update
  on public.invoice_templates for update to authenticated
  using ((select public.has_permission('invoice_templates', 'update')))
  with check ((select public.has_permission('invoice_templates', 'update')));

create policy invoice_templates_delete
  on public.invoice_templates for delete to authenticated
  using ((select public.has_permission('invoice_templates', 'delete')));

-- Permission matrix for this table: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoice_templates', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'invoice_templates', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoice_templates', true, true,  true,  true);


-- The bucket that holds the assets the templates use (one folder per company id): public, small files, no SVG.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'invoice-assets', 'invoice-assets', true, 5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'font/woff2', 'font/woff']
)
on conflict (id) do nothing;

-- Files in the bucket follow the table's permissions. Anon gets nothing.
create policy invoice_asset_files_select
  on storage.objects for select to authenticated
  using (bucket_id = 'invoice-assets' and (select public.has_permission('invoice_templates', 'read')));

create policy invoice_asset_files_insert
  on storage.objects for insert to authenticated
  with check (bucket_id = 'invoice-assets' and (select public.has_permission('invoice_templates', 'create')));

create policy invoice_asset_files_update
  on storage.objects for update to authenticated
  using (bucket_id = 'invoice-assets' and (select public.has_permission('invoice_templates', 'update')))
  with check (bucket_id = 'invoice-assets' and (select public.has_permission('invoice_templates', 'update')));

create policy invoice_asset_files_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'invoice-assets' and (select public.has_permission('invoice_templates', 'delete')));
