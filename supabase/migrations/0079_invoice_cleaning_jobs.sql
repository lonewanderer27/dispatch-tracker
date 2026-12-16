-- 0079_invoice_cleaning_jobs: replace invoices.cleaning_job_id with a many-to-many join table
-- invoice_cleaning_jobs, let save_invoice record p_cleaning_job_ids, and add
-- get_invoices_for_cleaning_jobs for checking 1 or N jobs before creating an invoice.

-- 1. Update invoices_check_links before dropping invoices.cleaning_job_id.
create or replace function public.invoices_check_links()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_template_company uuid;
  v_template_draft   boolean;
begin
  if tg_op = 'INSERT'
     or new.issued_by_company_id is distinct from old.issued_by_company_id
     or new.invoice_template_id is distinct from old.invoice_template_id then
    select company_id, draft into v_template_company, v_template_draft
      from public.invoice_templates where id = new.invoice_template_id;
    if v_template_company is not null and v_template_company <> new.issued_by_company_id then
      raise exception 'invoice template % does not belong to the issuing company %', new.invoice_template_id, new.issued_by_company_id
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

drop index if exists public.invoices_cleaning_job_id_idx;
alter table public.invoices drop column cleaning_job_id;


-- 2. Join table: one invoice can cover 0, 1 or many cleaning jobs. Only a draft's links can change.
create table public.invoice_cleaning_jobs (
  invoice_id      uuid not null references public.invoices (id),
  cleaning_job_id uuid not null references public.cleaning_jobs (id),
  primary key (invoice_id, cleaning_job_id)
);

create index invoice_cleaning_jobs_cleaning_job_id_idx
  on public.invoice_cleaning_jobs (cleaning_job_id);

create function public.invoice_cleaning_jobs_block_non_draft()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_invoice_id uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
  v_status     uuid;
begin
  if tg_op = 'UPDATE' and new.invoice_id <> old.invoice_id then
    raise exception 'a cleaning job link cannot move to another invoice'
      using errcode = 'restrict_violation';
  end if;
  select invoice_status_id into v_status from public.invoices where id = v_invoice_id;
  if v_status is distinct from '20000000-0000-0000-0000-000000000001' then
    raise exception 'invoice % is not a draft: its cleaning jobs cannot be changed', v_invoice_id
      using errcode = 'restrict_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger invoice_cleaning_jobs_block_non_draft
  before insert or update or delete on public.invoice_cleaning_jobs
  for each row execute function public.invoice_cleaning_jobs_block_non_draft();

alter table public.invoice_cleaning_jobs enable row level security;

revoke all on public.invoice_cleaning_jobs from anon, authenticated;
grant select, insert, update, delete on public.invoice_cleaning_jobs to authenticated;

create policy invoice_cleaning_jobs_select
  on public.invoice_cleaning_jobs for select to authenticated
  using ((select public.has_permission('invoice_cleaning_jobs', 'read')));

create policy invoice_cleaning_jobs_insert
  on public.invoice_cleaning_jobs for insert to authenticated
  with check ((select public.has_permission('invoice_cleaning_jobs', 'create')));

create policy invoice_cleaning_jobs_update
  on public.invoice_cleaning_jobs for update to authenticated
  using ((select public.has_permission('invoice_cleaning_jobs', 'update')))
  with check ((select public.has_permission('invoice_cleaning_jobs', 'update')));

create policy invoice_cleaning_jobs_delete
  on public.invoice_cleaning_jobs for delete to authenticated
  using ((select public.has_permission('invoice_cleaning_jobs', 'delete')));

-- Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoice_cleaning_jobs', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'invoice_cleaning_jobs', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoice_cleaning_jobs', true, true,  true,  true);


-- 3. save_invoice gains p_cleaning_job_ids uuid[] and p_replace_draft_invoice_ids uuid[] at the end.
drop function if exists public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text);

create function public.save_invoice(
  p_invoice_id                uuid,
  p_expected_updated_at       timestamptz,
  p_issued_by_company_id      uuid,
  p_client_id                 uuid,
  p_bill_to_company_id        uuid,
  p_invoice_template_id       uuid,
  p_invoice_date              date,
  p_due_date                  date,
  p_notes                     text,
  p_lines                     jsonb,
  p_terms_and_conditions      text default null,
  p_cleaning_job_ids          uuid[] default null,
  p_replace_draft_invoice_ids uuid[] default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_priced      jsonb;
  v_id          uuid := p_invoice_id;
  v_prefix      text;
  v_date        text;
  v_number      text;
  v_replace_ids uuid[];
  v_replaced    integer;
begin
  if not public.has_permission('invoices', case when p_invoice_id is null then 'create' else 'update' end) then
    raise exception 'You do not have permission to save invoices' using errcode = '42501';
  end if;
  if p_invoice_date is null then
    raise exception 'An invoice needs a date' using errcode = '22023';
  end if;

  v_priced := public.price_invoice_lines(p_lines, p_issued_by_company_id);

  if p_invoice_id is null then
    v_prefix := public.invoice_number_prefix(p_issued_by_company_id);
    v_date := to_char(p_invoice_date, 'YYYYMMDD');
    perform pg_advisory_xact_lock(hashtext(v_prefix || '-' || v_date));
    select v_prefix || '-' || v_date || '-' || lpad((count(*) + 1)::text, 2, '0')
      into v_number
      from public.invoices
     where invoice_number like v_prefix || '-' || v_date || '-%';

    insert into public.invoices (
      issued_by_company_id, client_id, bill_to_company_id, invoice_template_id, invoice_number,
      invoice_date, due_date, notes, terms_and_conditions, gst_percent, subtotal, gst_amount, total
    ) values (
      p_issued_by_company_id, p_client_id, p_bill_to_company_id, p_invoice_template_id, v_number,
      p_invoice_date, p_due_date, nullif(trim(p_notes), ''),
      nullif(trim(p_terms_and_conditions), ''),
      (v_priced ->> 'gst_percent')::numeric, (v_priced ->> 'subtotal')::numeric,
      (v_priced ->> 'gst_amount')::numeric, (v_priced ->> 'total')::numeric
    )
    returning id into v_id;

    if coalesce(cardinality(p_cleaning_job_ids), 0) > 0 then
      insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
      select v_id, jid
        from unnest(p_cleaning_job_ids) as jid
      on conflict (invoice_id, cleaning_job_id) do nothing;
    end if;

    if coalesce(cardinality(p_replace_draft_invoice_ids), 0) > 0 then
      if not public.has_permission('invoices', 'update') then
        raise exception 'You do not have permission to discard draft invoices' using errcode = '42501';
      end if;
      select array_agg(distinct x) into v_replace_ids
        from unnest(p_replace_draft_invoice_ids) as x;
      update public.invoices
         set invoice_status_id = '20000000-0000-0000-0000-000000000004',
             void_reason = 'Superseded by invoice ' || v_number
       where id = any (v_replace_ids)
         and invoice_status_id = '20000000-0000-0000-0000-000000000001';
      get diagnostics v_replaced = row_count;
      if v_replaced <> coalesce(cardinality(v_replace_ids), 0) then
        raise exception 'One of the existing draft invoices changed status or no longer exists. Reload and try again.'
          using errcode = '40001';
      end if;
    end if;
  else
    update public.invoices
       set issued_by_company_id = p_issued_by_company_id,
           client_id = p_client_id,
           bill_to_company_id = p_bill_to_company_id,
           invoice_template_id = p_invoice_template_id,
           invoice_date = p_invoice_date,
           due_date = p_due_date,
           notes = nullif(trim(p_notes), ''),
           terms_and_conditions = nullif(trim(p_terms_and_conditions), ''),
           gst_percent = (v_priced ->> 'gst_percent')::numeric,
           subtotal = (v_priced ->> 'subtotal')::numeric,
           gst_amount = (v_priced ->> 'gst_amount')::numeric,
           total = (v_priced ->> 'total')::numeric
     where id = p_invoice_id
       and invoice_status_id = '20000000-0000-0000-0000-000000000001'
       and updated_at = p_expected_updated_at;
    if not found then
      raise exception 'That invoice was changed by someone else, is no longer a draft, or no longer exists. Reload and try again.'
        using errcode = '40001';
    end if;
    delete from public.invoice_lines where invoice_id = v_id;

    if p_cleaning_job_ids is not null then
      delete from public.invoice_cleaning_jobs where invoice_id = v_id;
      if cardinality(p_cleaning_job_ids) > 0 then
        insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
        select v_id, jid
          from unnest(p_cleaning_job_ids) as jid
        on conflict (invoice_id, cleaning_job_id) do nothing;
      end if;
    end if;
  end if;

  insert into public.invoice_lines (invoice_id, position, description, quantity, unit_price)
  select v_id, (l ->> 'position')::integer, l ->> 'description', (l ->> 'quantity')::numeric, (l ->> 'unit_price')::numeric
    from jsonb_array_elements(v_priced -> 'lines') as l;

  return v_id;
end;
$$;

revoke execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[]) from public, anon;
grant  execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[]) to authenticated;


-- 4. Existing-invoice lookup for 1 or N cleaning jobs (deduplicated per invoice).
-- Voided invoices are excluded unless p_include_void is true.
create function public.get_invoices_for_cleaning_jobs(
  p_cleaning_job_ids uuid[],
  p_include_void     boolean default false
)
returns table (
  id               uuid,
  invoice_number   text,
  invoice_date     date,
  due_date         date,
  bill_to_name     text,
  bill_to_kind     text,
  issued_by_name   text,
  total            numeric,
  status_id        uuid,
  status_name      text,
  cleaning_job_ids uuid[]
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
begin
  if coalesce(cardinality(p_cleaning_job_ids), 0) = 0 then
    return;
  end if;

  return query
  select
    i.id,
    i.invoice_number,
    i.invoice_date,
    i.due_date,
    coalesce(c.name, bc.name) as bill_to_name,
    case when i.client_id is not null then 'client' else 'company' end as bill_to_kind,
    ic.name as issued_by_name,
    i.total,
    i.invoice_status_id as status_id,
    s.name as status_name,
    array_agg(distinct icj.cleaning_job_id order by icj.cleaning_job_id) as cleaning_job_ids
  from public.invoice_cleaning_jobs icj
  join public.invoices i on i.id = icj.invoice_id
  join public.invoice_statuses s on s.id = i.invoice_status_id
  join public.companies ic on ic.id = i.issued_by_company_id
  left join public.clients c on c.id = i.client_id
  left join public.companies bc on bc.id = i.bill_to_company_id
  where icj.cleaning_job_id = any (p_cleaning_job_ids)
    and (coalesce(p_include_void, false)
         or i.invoice_status_id <> '20000000-0000-0000-0000-000000000004')
  group by
    i.id,
    i.invoice_number,
    i.invoice_date,
    i.due_date,
    coalesce(c.name, bc.name),
    case when i.client_id is not null then 'client' else 'company' end,
    ic.name,
    i.total,
    i.invoice_status_id,
    s.name
  order by i.invoice_date desc, i.invoice_number desc, i.id;
end;
$$;

revoke execute on function public.get_invoices_for_cleaning_jobs(uuid[], boolean) from public, anon;
grant  execute on function public.get_invoices_for_cleaning_jobs(uuid[], boolean) to authenticated;
