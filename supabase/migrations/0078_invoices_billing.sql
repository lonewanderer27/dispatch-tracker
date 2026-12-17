-- 0078_invoices_billing: invoices billed to a client or a company, with lines, totals, payment, a
-- number, notes and terms and conditions (T3C-B73). Also adds the style (variant) of an invoice
-- template.
--
-- Status ids are the fixed ids from 20_invoice_statuses.sql:
--   ...0001 Draft, ...0002 Sent, ...0003 Paid, ...0004 Void.

-- 1. Template variants. A company has one current template per variant (latest non-draft version).
alter table public.invoice_templates
  add column variant text not null default 'classic'
    constraint invoice_templates_variant_not_blank check (char_length(trim(variant)) > 0);

alter table public.invoice_templates drop constraint invoice_templates_company_id_version_key;
alter table public.invoice_templates
  add constraint invoice_templates_company_id_variant_version_key unique (company_id, variant, version);


-- 2. New invoice columns. An invoice is no longer tied to a cleaning job and bills a client or a company.
alter table public.invoices
  alter column cleaning_job_id drop not null,
  alter column client_id drop not null,
  add column bill_to_company_id  uuid references public.companies (id),
  add column issued_by_company_id uuid references public.companies (id),
  add column invoice_number      text,
  add column invoice_date        date not null default current_date,
  add column due_date            date,
  add column notes               text,
  add column terms_and_conditions text,
  add column void_reason         text,
  add column gst_percent         numeric(5, 2)  not null default 0 check (gst_percent between 0 and 100),
  add column subtotal            numeric(12, 2) not null default 0 check (subtotal >= 0),
  add column gst_amount          numeric(12, 2) not null default 0 check (gst_amount >= 0),
  add column total               numeric(12, 2) not null default 0 check (total >= 0),
  add column paid_on             date,
  add column payment_method      text,
  add column payment_reference   text,
  add column updated_at          timestamptz not null default now();

-- Existing rows (none on a fresh stack): the issuer is the template's company, the number a LEGACY one.
-- The edit-freeze trigger is switched off for this one backfill.
alter table public.invoices disable trigger user;
update public.invoices i
   set issued_by_company_id = t.company_id,
       invoice_number = 'LEGACY-' || left(i.id::text, 8)
  from public.invoice_templates t
 where t.id = i.invoice_template_id;
alter table public.invoices enable trigger user;

alter table public.invoices
  alter column issued_by_company_id set not null,
  alter column invoice_number set not null;

alter table public.invoices
  add constraint invoices_invoice_number_key unique (invoice_number),
  add constraint invoices_invoice_number_not_blank check (char_length(trim(invoice_number)) > 0),
  add constraint invoices_bill_to_one check (num_nonnulls(client_id, bill_to_company_id) = 1),
  add constraint invoices_bill_to_not_issuer check (bill_to_company_id is distinct from issued_by_company_id),
  add constraint invoices_due_after_invoice_date check (due_date is null or due_date >= invoice_date),
  add constraint invoices_paid_matches_status
    check ((invoice_status_id = '20000000-0000-0000-0000-000000000003') = (paid_on is not null)),
  add constraint invoices_payment_only_when_paid
    check (paid_on is not null or (payment_method is null and payment_reference is null)),
  add constraint invoices_payment_method_not_blank
    check (payment_method is null or char_length(trim(payment_method)) > 0),
  add constraint invoices_payment_reference_not_blank
    check (payment_reference is null or char_length(trim(payment_reference)) > 0);

create index invoices_bill_to_company_id_idx on public.invoices (bill_to_company_id);
create index invoices_issued_by_company_id_idx on public.invoices (issued_by_company_id);
create index invoices_invoice_date_idx on public.invoices (invoice_date);


-- 3. Triggers. Each replaces the 0056 function of the same purpose.

-- The template must belong to the issuing company and must not be a draft; a job and a client, when both
-- are set, must match. An id that does not exist is left to the foreign keys. Applies to every role.
create or replace function public.invoices_check_links()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_job_client       uuid;
  v_template_company uuid;
  v_template_draft   boolean;
begin
  if new.cleaning_job_id is not null and new.client_id is not null
     and (tg_op = 'INSERT'
          or new.cleaning_job_id is distinct from old.cleaning_job_id
          or new.client_id is distinct from old.client_id) then
    select client_id into v_job_client from public.cleaning_jobs where id = new.cleaning_job_id;
    if v_job_client is not null and v_job_client <> new.client_id then
      raise exception 'invoice client % is not the client % of cleaning job %', new.client_id, v_job_client, new.cleaning_job_id
        using errcode = 'check_violation';
    end if;
  end if;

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

-- A new invoice must be a draft. After that, status moves: Draft to Sent, Draft to Void, Sent to Paid,
-- Sent to Void, Paid to Sent (unmark paid). Void is final. Applies to every role.
create or replace function public.invoices_check_status_move()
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
       ('20000000-0000-0000-0000-000000000001'::uuid, '20000000-0000-0000-0000-000000000004'::uuid),  -- Draft to Void
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000003'::uuid),  -- Sent to Paid
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000004'::uuid),  -- Sent to Void
       ('20000000-0000-0000-0000-000000000003'::uuid, '20000000-0000-0000-0000-000000000002'::uuid)   -- Paid to Sent
     ) then
    raise exception 'invoice % cannot move from status % to status %', old.id, old.invoice_status_id, new.invoice_status_id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- A sent, paid or void invoice is final apart from its status, its payment details, its void reason and
-- updated_at. Only a draft can be edited. Applies to every role.
create or replace function public.invoices_block_sent_edits()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.invoice_status_id in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004')  -- Sent, Paid, Void
     and (to_jsonb(new) - array['invoice_status_id', 'paid_on', 'payment_method', 'payment_reference', 'void_reason', 'updated_at'])
         is distinct from
         (to_jsonb(old) - array['invoice_status_id', 'paid_on', 'payment_method', 'payment_reference', 'void_reason', 'updated_at']) then
    raise exception 'invoice % is sent, paid or void: only its status and payment details can be changed', old.id
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

-- An invoice is never deleted, whatever its status: void it instead. Applies to every role.
create function public.invoices_block_deletes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'invoice % cannot be deleted: void it instead', old.id
    using errcode = 'restrict_violation';
end;
$$;

drop trigger invoices_block_sent_deletes on public.invoices;
drop function public.invoices_block_sent_deletes();
create trigger invoices_block_deletes
  before delete on public.invoices
  for each row execute function public.invoices_block_deletes();

-- updated_at changes on every update. The Edit page sends the value it loaded (compare-and-set, 0019).
create function public.invoices_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger invoices_set_updated_at
  before update on public.invoices
  for each row execute function public.invoices_set_updated_at();

-- Nobody deletes an invoice, so nobody is granted or permitted to.
revoke delete on public.invoices from authenticated;
update public.app_permissions set "delete" = false where resource = 'invoices';


-- 4. Invoice lines: what the invoice charges for. Only a draft's lines can change.
create table public.invoice_lines (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices (id),
  position    integer not null check (position >= 1),
  description text not null check (char_length(trim(description)) > 0),
  quantity    numeric(10, 2) not null check (quantity > 0),
  unit_price  numeric(12, 2) not null check (unit_price >= 0),
  constraint invoice_lines_invoice_id_position_key unique (invoice_id, position)
);

create index invoice_lines_invoice_id_idx on public.invoice_lines (invoice_id);

create function public.invoice_lines_block_non_draft()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_invoice_id uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
  v_status     uuid;
begin
  if tg_op = 'UPDATE' and new.invoice_id <> old.invoice_id then
    raise exception 'a line cannot move to another invoice'
      using errcode = 'restrict_violation';
  end if;
  select invoice_status_id into v_status from public.invoices where id = v_invoice_id;
  if v_status is distinct from '20000000-0000-0000-0000-000000000001' then
    raise exception 'invoice % is not a draft: its lines cannot be changed', v_invoice_id
      using errcode = 'restrict_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger invoice_lines_block_non_draft
  before insert or update or delete on public.invoice_lines
  for each row execute function public.invoice_lines_block_non_draft();

alter table public.invoice_lines enable row level security;

revoke all on public.invoice_lines from anon, authenticated;
grant select, insert, update, delete on public.invoice_lines to authenticated;

create policy invoice_lines_select
  on public.invoice_lines for select to authenticated
  using ((select public.has_permission('invoice_lines', 'read')));

create policy invoice_lines_insert
  on public.invoice_lines for insert to authenticated
  with check ((select public.has_permission('invoice_lines', 'create')));

create policy invoice_lines_update
  on public.invoice_lines for update to authenticated
  using ((select public.has_permission('invoice_lines', 'update')))
  with check ((select public.has_permission('invoice_lines', 'update')));

create policy invoice_lines_delete
  on public.invoice_lines for delete to authenticated
  using ((select public.has_permission('invoice_lines', 'delete')));

-- Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoice_lines', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'invoice_lines', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoice_lines', true, true,  true,  true);


-- 5. Functions. All are security invoker: RLS and has_permission still decide what the caller may do.

-- The prefix of a company's invoice numbers: the initials of its name without a leading "The"
-- ("The Tidy Team" gives TT). A company with no usable initials gets INV.
create function public.invoice_number_prefix(p_company_id uuid)
returns text
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(
    (select nullif(upper(string_agg(left(w.word, 1), '' order by w.ord)), '')
       from public.companies c,
            regexp_split_to_table(regexp_replace(c.name, '^the\s+', '', 'i'), '\s+') with ordinality as w(word, ord)
      where c.id = p_company_id and w.word ~ '^[[:alnum:]]'),
    'INV')
$$;

-- Prices invoice lines for a company: each line's amount, the subtotal, the company's GST rate, the GST and
-- the total, all rounded to cents. The same function prices a preview and a save, so they cannot disagree.
-- p_lines is a JSON array of { description, quantity, unit_price }.
create function public.price_invoice_lines(p_lines jsonb, p_company_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_gst        numeric(5, 2);
  v_subtotal   numeric(12, 2);
  v_gst_amount numeric(12, 2);
  v_lines      jsonb;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'An invoice needs at least one line' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_lines) as l(description text, quantity numeric, unit_price numeric)
     where l.description is null or char_length(trim(l.description)) = 0
        or l.quantity is null or round(l.quantity, 2) <= 0
        or l.unit_price is null or round(l.unit_price, 2) < 0
  ) then
    raise exception 'Every line needs a description, a quantity above 0 and a price of 0 or more' using errcode = '22023';
  end if;

  select gst_percent into v_gst from public.company_billing_details where company_id = p_company_id;
  if v_gst is null then
    raise exception 'The issuing company has no GST rate set' using errcode = '22023';
  end if;

  select
    coalesce(jsonb_agg(jsonb_build_object(
      'position', l.ord,
      'description', trim(l.description),
      'quantity', round(l.quantity, 2),
      'unit_price', round(l.unit_price, 2),
      'amount', round(round(l.quantity, 2) * round(l.unit_price, 2), 2)
    ) order by l.ord), '[]'::jsonb),
    coalesce(sum(round(round(l.quantity, 2) * round(l.unit_price, 2), 2)), 0)
  into v_lines, v_subtotal
  from rows from (jsonb_to_recordset(p_lines) as (description text, quantity numeric, unit_price numeric))
         with ordinality as l(description, quantity, unit_price, ord);

  v_gst_amount := round(v_subtotal * v_gst / 100, 2);

  return jsonb_build_object(
    'gst_percent', v_gst,
    'subtotal', v_subtotal,
    'gst_amount', v_gst_amount,
    'total', v_subtotal + v_gst_amount,
    'lines', v_lines
  );
end;
$$;

-- Creates a draft invoice (p_invoice_id null) or replaces a draft's fields (dates, notes, terms and
-- conditions) and lines. The number is made
-- on the first save: PREFIX-YYYYMMDD-NN. An update changes the draft only while its updated_at is still
-- p_expected_updated_at, so a stale screen cannot overwrite a newer save (0019): that raises 40001.
-- Exactly one of p_client_id and p_bill_to_company_id is set. Returns the invoice id.
create function public.save_invoice(
  p_invoice_id          uuid,
  p_expected_updated_at timestamptz,
  p_issued_by_company_id uuid,
  p_client_id           uuid,
  p_bill_to_company_id  uuid,
  p_invoice_template_id uuid,
  p_invoice_date        date,
  p_due_date            date,
  p_notes               text,
  p_lines               jsonb,
  p_terms_and_conditions text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_priced jsonb;
  v_id     uuid := p_invoice_id;
  v_prefix text;
  v_date   text;
  v_number text;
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
  end if;

  insert into public.invoice_lines (invoice_id, position, description, quantity, unit_price)
  select v_id, (l ->> 'position')::integer, l ->> 'description', (l ->> 'quantity')::numeric, (l ->> 'unit_price')::numeric
    from jsonb_array_elements(v_priced -> 'lines') as l;

  return v_id;
end;
$$;

-- Draft to Sent. Locks the template the invoice uses (0018), so the invoice always renders as it was issued.
create function public.issue_invoice(p_invoice_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_template uuid;
begin
  if not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000002'
   where id = p_invoice_id
     and invoice_status_id = '20000000-0000-0000-0000-000000000001'
  returning invoice_template_id into v_template;
  if not found then
    raise exception 'That invoice was changed by someone else, is no longer a draft, or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
  if not exists (select 1 from public.invoice_lines where invoice_id = p_invoice_id) then
    raise exception 'An invoice needs at least one line' using errcode = '22023';
  end if;
  update public.invoice_templates set locked = true where id = v_template and not locked;
end;
$$;

-- Draft or Sent to Void, with an optional reason. A paid invoice is unmarked first. Compare-and-set (0019).
create function public.void_invoice(
  p_invoice_id         uuid,
  p_expected_status_id uuid,
  p_reason             text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is null
     or p_expected_status_id not in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002') then
    raise exception 'Only a draft or sent invoice can be voided' using errcode = '22023';
  end if;
  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000004',
         void_reason = nullif(trim(p_reason), '')
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id;
  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
end;
$$;

-- Sent to Paid, with the date the money arrived. Compare-and-set (0019).
create function public.mark_invoice_paid(
  p_invoice_id         uuid,
  p_expected_status_id uuid,
  p_paid_on            date,
  p_payment_method     text default null,
  p_payment_reference  text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is distinct from '20000000-0000-0000-0000-000000000002' then
    raise exception 'Only a sent invoice can be marked paid' using errcode = '22023';
  end if;
  -- One day of slack, because the user's date can be a day ahead of the database's.
  if p_paid_on is null or p_paid_on > current_date + 1 then
    raise exception 'The paid date is required and cannot be in the future' using errcode = '22023';
  end if;
  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000003',
         paid_on = p_paid_on,
         payment_method = nullif(trim(p_payment_method), ''),
         payment_reference = nullif(trim(p_payment_reference), '')
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id;
  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
end;
$$;

-- Paid back to Sent, clearing the payment details. Compare-and-set (0019).
create function public.unmark_invoice_paid(
  p_invoice_id         uuid,
  p_expected_status_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is distinct from '20000000-0000-0000-0000-000000000003' then
    raise exception 'Only a paid invoice can be unmarked' using errcode = '22023';
  end if;
  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000002',
         paid_on = null,
         payment_method = null,
         payment_reference = null
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id;
  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
end;
$$;

-- One page of the Invoices list, searched, sorted and counted in the database (same shape as get_clients).
-- Search: each word must match the invoice number or the bill-to name, ignoring case.
-- Voided invoices are left out unless p_include_void is true or p_status_ids names the Void status.
-- Sort: date, number, client, total or status (life-cycle order).
create function public.get_invoices(
  p_search       text      default null,
  p_status_ids   uuid[]    default null,
  p_include_void boolean   default false,
  p_sort_by      text      default 'date',
  p_sort_dir     text      default 'desc',
  p_page         integer   default 1,
  p_page_size    integer   default 10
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
  paid_on          date,
  updated_at       timestamptz,
  total_count      bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_size   integer := least(greatest(coalesce(p_page_size, 10), 1), 100);
  v_offset integer := (greatest(coalesce(p_page, 1), 1) - 1) * v_size;
  v_words  text[] := array(
    select lower(w) from regexp_split_to_table(trim(coalesce(p_search, '')), '\s+') as w where w <> ''
  );
  v_order  uuid[] := array[
    '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004']::uuid[];
begin
  if p_sort_by is null or p_sort_by not in ('date', 'number', 'client', 'total', 'status') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;

  return query
  with filtered as (
    select i.id, i.invoice_number, i.invoice_date, i.due_date,
           coalesce(c.name, bc.name) as bill_to_name,
           case when i.client_id is not null then 'client' else 'company' end as bill_to_kind,
           ic.name as issued_by_name,
           i.total, i.invoice_status_id as status_id, s.name as status_name, i.paid_on, i.updated_at
    from public.invoices i
    join public.invoice_statuses s on s.id = i.invoice_status_id
    join public.companies ic on ic.id = i.issued_by_company_id
    left join public.clients c on c.id = i.client_id
    left join public.companies bc on bc.id = i.bill_to_company_id
    where (coalesce(cardinality(p_status_ids), 0) = 0 or i.invoice_status_id = any (p_status_ids))
      and (coalesce(p_include_void, false)
           or i.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
           or i.invoice_status_id = any (coalesce(p_status_ids, array[]::uuid[])))
      and not exists (
        select 1
        from unnest(v_words) as w
        where strpos(lower(i.invoice_number), w) = 0
          and strpos(lower(coalesce(c.name, bc.name)), w) = 0
      )
  ),
  ranked as (
    select
      f.id,
      count(*) over () as total_count,
      row_number() over (
        order by
          case when p_sort_by = 'date' and p_sort_dir = 'asc'     then f.invoice_date end asc  nulls last,
          case when p_sort_by = 'date' and p_sort_dir = 'desc'    then f.invoice_date end desc nulls last,
          case when p_sort_by = 'number' and p_sort_dir = 'asc'   then lower(f.invoice_number) end asc  nulls last,
          case when p_sort_by = 'number' and p_sort_dir = 'desc'  then lower(f.invoice_number) end desc nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'asc'   then lower(f.bill_to_name) end asc  nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'desc'  then lower(f.bill_to_name) end desc nulls last,
          case when p_sort_by = 'total' and p_sort_dir = 'asc'    then f.total end asc  nulls last,
          case when p_sort_by = 'total' and p_sort_dir = 'desc'   then f.total end desc nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'asc'   then array_position(v_order, f.status_id) end asc  nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'desc'  then array_position(v_order, f.status_id) end desc nulls last,
          f.invoice_date desc,
          f.invoice_number desc,
          f.id
      ) as pos
    from filtered f
  )
  select f.id, f.invoice_number, f.invoice_date, f.due_date, f.bill_to_name, f.bill_to_kind, f.issued_by_name,
         f.total, f.status_id, f.status_name, f.paid_on, f.updated_at, r.total_count
  from ranked r
  join filtered f on f.id = r.id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

-- Only signed-in users call these; has_permission inside each one still decides.
revoke execute on function public.invoice_number_prefix(uuid) from public, anon;
grant  execute on function public.invoice_number_prefix(uuid) to authenticated;

revoke execute on function public.price_invoice_lines(jsonb, uuid) from public, anon;
grant  execute on function public.price_invoice_lines(jsonb, uuid) to authenticated;

revoke execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text) from public, anon;
grant  execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text) to authenticated;

revoke execute on function public.issue_invoice(uuid) from public, anon;
grant  execute on function public.issue_invoice(uuid) to authenticated;

revoke execute on function public.void_invoice(uuid, uuid, text) from public, anon;
grant  execute on function public.void_invoice(uuid, uuid, text) to authenticated;

revoke execute on function public.mark_invoice_paid(uuid, uuid, date, text, text) from public, anon;
grant  execute on function public.mark_invoice_paid(uuid, uuid, date, text, text) to authenticated;

revoke execute on function public.unmark_invoice_paid(uuid, uuid) from public, anon;
grant  execute on function public.unmark_invoice_paid(uuid, uuid) to authenticated;

revoke execute on function public.get_invoices(text, uuid[], boolean, text, text, integer, integer) from public, anon;
grant  execute on function public.get_invoices(text, uuid[], boolean, text, text, integer, integer) to authenticated;
