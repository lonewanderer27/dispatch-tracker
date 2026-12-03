-- 0056_invoices: invoices raised for completed cleans.

create table public.invoices (
  id                  uuid primary key default gen_random_uuid(),
  cleaning_job_id     uuid not null references public.cleaning_jobs (id),
  client_id           uuid not null references public.clients (id),
  invoice_status_id   uuid not null
    default '20000000-0000-0000-0000-000000000001'  -- Draft (fixed id seeded by 20_invoice_statuses.sql)
    references public.invoice_statuses (id),
  invoice_template_id uuid not null references public.invoice_templates (id),
  description         text,
  -- The answers: the values the template's placeholders need, as a JSON object keyed by placeholder name.
  data                jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object')
);

-- A sent, paid or void invoice is final apart from its status. Only a draft can be edited. Applies to every role.
create function public.invoices_block_sent_edits()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.invoice_status_id in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004')  -- Sent, Paid, Void
     and (to_jsonb(new) - 'invoice_status_id') is distinct from (to_jsonb(old) - 'invoice_status_id') then
    raise exception 'invoice % is sent, paid or void: only its status can be changed', old.id
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create trigger invoices_block_sent_edits
  before update on public.invoices
  for each row execute function public.invoices_block_sent_edits();

-- A sent or paid invoice cannot be deleted. Void it first; a draft or void invoice can be deleted. Applies to every role.
create function public.invoices_block_sent_deletes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.invoice_status_id in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003') then  -- Sent, Paid
    raise exception 'invoice % is sent or paid and cannot be deleted', old.id
      using errcode = 'restrict_violation';
  end if;
  return old;
end;
$$;

-- The invoice's client must be the job's client, its template must belong to the client's company, and the
-- template must not be a draft. An id that does not exist is left to the foreign keys. Applies to every role.
create function public.invoices_check_links()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_job_client       uuid;
  v_client_company   uuid;
  v_template_company uuid;
  v_template_draft   boolean;
begin
  if tg_op = 'INSERT'
     or new.cleaning_job_id is distinct from old.cleaning_job_id
     or new.client_id is distinct from old.client_id then
    select client_id into v_job_client from public.cleaning_jobs where id = new.cleaning_job_id;
    if v_job_client is not null and v_job_client <> new.client_id then
      raise exception 'invoice client % is not the client % of cleaning job %', new.client_id, v_job_client, new.cleaning_job_id
        using errcode = 'check_violation';
    end if;
  end if;

  if tg_op = 'INSERT'
     or new.client_id is distinct from old.client_id
     or new.invoice_template_id is distinct from old.invoice_template_id then
    select company_id into v_client_company from public.clients where id = new.client_id;
    select company_id, draft into v_template_company, v_template_draft
      from public.invoice_templates where id = new.invoice_template_id;
    if v_client_company is not null and v_template_company is not null and v_template_company <> v_client_company then
      raise exception 'invoice template % does not belong to the company of client %', new.invoice_template_id, new.client_id
        using errcode = 'check_violation';
    end if;
    if (tg_op = 'INSERT' or new.invoice_template_id is distinct from old.invoice_template_id) and v_template_draft then
      raise exception 'invoice template % is a draft and cannot be used for an invoice', new.invoice_template_id
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

create trigger invoices_check_links
  before insert or update on public.invoices
  for each row execute function public.invoices_check_links();

-- A new invoice must be a draft. After that, status moves: Draft to Sent, Sent to Paid, Sent to Void, Paid to Void.
-- Void is final. Applies to every role.
create function public.invoices_check_status_move()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.invoice_status_id is not null and new.invoice_status_id <> '20000000-0000-0000-0000-000000000001' then
      raise exception 'a new invoice must be a draft'
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  if new.invoice_status_id is distinct from old.invoice_status_id
     and (old.invoice_status_id, new.invoice_status_id) not in (
       ('20000000-0000-0000-0000-000000000001'::uuid, '20000000-0000-0000-0000-000000000002'::uuid),  -- Draft to Sent
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000003'::uuid),  -- Sent to Paid
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000004'::uuid),  -- Sent to Void
       ('20000000-0000-0000-0000-000000000003'::uuid, '20000000-0000-0000-0000-000000000004'::uuid)   -- Paid to Void
     ) then
    raise exception 'invoice % cannot move from status % to status %', old.id, old.invoice_status_id, new.invoice_status_id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger invoices_check_status_move
  before insert or update on public.invoices
  for each row execute function public.invoices_check_status_move();

create trigger invoices_block_sent_deletes
  before delete on public.invoices
  for each row execute function public.invoices_block_sent_deletes();

create index invoices_cleaning_job_id_idx on public.invoices (cleaning_job_id);
create index invoices_client_id_idx on public.invoices (client_id);
create index invoices_invoice_status_id_idx on public.invoices (invoice_status_id);
create index invoices_invoice_template_id_idx on public.invoices (invoice_template_id);


-- RLS on, deny by default. Anon gets nothing; authenticated gets what is granted below.
alter table public.invoices enable row level security;

revoke all on public.invoices from anon, authenticated;
grant select, insert, update, delete on public.invoices to authenticated;

-- Access comes from app_permissions: one policy per action.
create policy invoices_select
  on public.invoices for select to authenticated
  using ((select public.has_permission('invoices', 'read')));

create policy invoices_insert
  on public.invoices for insert to authenticated
  with check ((select public.has_permission('invoices', 'create')));

create policy invoices_update
  on public.invoices for update to authenticated
  using ((select public.has_permission('invoices', 'update')))
  with check ((select public.has_permission('invoices', 'update')));

create policy invoices_delete
  on public.invoices for delete to authenticated
  using ((select public.has_permission('invoices', 'delete')));

-- Permission matrix for this table: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoices', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'invoices', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoices', true, true,  true,  true);
