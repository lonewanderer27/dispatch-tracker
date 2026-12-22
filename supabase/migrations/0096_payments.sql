-- 0096_payments: payments ledger against invoices, trigger-maintained invoices.paid_amount, and
-- covering indexes for fast list/payment-status reads (T3C-B116).

-- 1. Materialized paid_amount on invoices (maintained solely by payments triggers).
alter table public.invoices
  add column paid_amount numeric(12, 2) not null default 0
    check (paid_amount >= 0),
  add constraint invoices_paid_amount_lte_total
    check (paid_amount <= total);

create or replace function public.invoices_block_sent_edits()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.invoice_status_id in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004')  -- Sent, Paid, Void
     and (to_jsonb(new) - array['invoice_status_id', 'paid_on', 'paid_amount', 'void_reason', 'updated_at'])
         is distinct from
         (to_jsonb(old) - array['invoice_status_id', 'paid_on', 'paid_amount', 'void_reason', 'updated_at']) then
    raise exception 'invoice % is sent, paid or void: only its status and payment details can be changed', old.id
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create function public.invoices_protect_paid_amount()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.paid_amount is distinct from old.paid_amount and pg_trigger_depth() <= 1 then
    raise exception 'invoices.paid_amount is managed by payments and cannot be edited directly'
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create trigger invoices_protect_paid_amount
  before update on public.invoices
  for each row execute function public.invoices_protect_paid_amount();


-- 2. Payments table.
create table public.payments (
  id                uuid primary key default gen_random_uuid(),
  invoice_id        uuid not null references public.invoices (id),
  amount            numeric(12, 2) not null check (amount > 0),
  paid_on           date not null default current_date,
  payment_method    text null check (payment_method is null or char_length(trim(payment_method)) > 0),
  payment_reference text null check (payment_reference is null or char_length(trim(payment_reference)) > 0),
  note              text null check (note is null or char_length(trim(note)) > 0),
  created_at        timestamptz not null default now()
);

create index payments_invoice_id_idx on public.payments (invoice_id);

-- Payments can only be added, edited or removed while the invoice is Sent, and cumulative
-- payments cannot exceed the invoice total. RPCs move Paid -> Sent before deleting payments.
create function public.payments_check_invoice_and_total()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice_id uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
  v_status     uuid;
  v_total      numeric(12, 2);
  v_paid       numeric(12, 2);
begin
  if tg_op = 'UPDATE' and new.invoice_id <> old.invoice_id then
    raise exception 'a payment cannot move to another invoice'
      using errcode = 'restrict_violation';
  end if;

  select invoice_status_id, total
    into v_status, v_total
    from public.invoices
   where id = v_invoice_id
   for update;

  if v_status is distinct from '20000000-0000-0000-0000-000000000002' then
    raise exception 'invoice % must be Sent to change its payments', v_invoice_id
      using errcode = 'restrict_violation';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  select coalesce(sum(amount), 0)
    into v_paid
    from public.payments
   where invoice_id = v_invoice_id
     and (tg_op = 'INSERT' or id <> old.id);

  if v_paid + new.amount > v_total then
    raise exception 'payments total % exceeds invoice total %', v_paid + new.amount, v_total
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger payments_check_invoice_and_total
  before insert or update or delete on public.payments
  for each row execute function public.payments_check_invoice_and_total();

-- Keeps invoices.paid_amount synchronized whenever payments are inserted, updated, or deleted,
-- and automatically marks a Sent invoice Paid (setting paid_on) as soon as payments reach total.
create function public.payments_sync_invoice_paid_amount()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_invoice_id     uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
  v_new_paid       numeric(12, 2);
  v_latest_paid_on date;
  v_total          numeric(12, 2);
  v_status         uuid;
begin
  select coalesce(sum(p.amount), 0), max(p.paid_on)
    into v_new_paid, v_latest_paid_on
    from public.payments p
   where p.invoice_id = v_invoice_id;

  select total, invoice_status_id
    into v_total, v_status
    from public.invoices
   where id = v_invoice_id;

  if tg_op in ('INSERT', 'UPDATE')
     and v_status = '20000000-0000-0000-0000-000000000002'
     and v_total > 0
     and v_new_paid = v_total then
    update public.invoices
       set paid_amount = v_new_paid,
           invoice_status_id = '20000000-0000-0000-0000-000000000003',
           paid_on = v_latest_paid_on
     where id = v_invoice_id;
  else
    update public.invoices
       set paid_amount = v_new_paid
     where id = v_invoice_id;
  end if;

  return null;
end;
$$;

create trigger payments_sync_invoice_paid_amount
  after insert or update or delete on public.payments
  for each row execute function public.payments_sync_invoice_paid_amount();


-- 3. Covering / partial indexes for fast get_cleaning_jobs payment status lookups & sorting.
drop index if exists public.invoice_cleaning_jobs_cleaning_job_id_idx;
create index invoice_cleaning_jobs_cleaning_job_id_idx
  on public.invoice_cleaning_jobs (cleaning_job_id)
  include (invoice_id);

create index invoices_active_payment_idx
  on public.invoices (id)
  include (invoice_number, invoice_status_id, total, paid_amount, invoice_date, updated_at)
  where invoice_status_id <> '20000000-0000-0000-0000-000000000004';


-- 4. RLS and permissions.
alter table public.payments enable row level security;

revoke all on public.payments from anon, authenticated;
grant select, insert, update, delete on public.payments to authenticated;

create policy payments_select
  on public.payments for select to authenticated
  using ((select public.has_permission('payments', 'read')));

create policy payments_insert
  on public.payments for insert to authenticated
  with check ((select public.has_permission('payments', 'create')));

create policy payments_update
  on public.payments for update to authenticated
  using ((select public.has_permission('payments', 'update')))
  with check ((select public.has_permission('payments', 'update')));

create policy payments_delete
  on public.payments for delete to authenticated
  using ((select public.has_permission('payments', 'delete')));

-- Permission matrix: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'payments', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'payments', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'payments', true, true,  true,  true);


-- 5. Backfill one full payment row for any already-Paid invoice with total > 0, then move
-- payment_method and payment_reference off public.invoices onto public.payments.
-- payments_sync_invoice_paid_amount stays enabled so invoices.paid_amount updates automatically.
alter table public.payments disable trigger payments_check_invoice_and_total;
insert into public.payments (invoice_id, amount, paid_on, payment_method, payment_reference)
select i.id, i.total, coalesce(i.paid_on, i.invoice_date), i.payment_method, i.payment_reference
  from public.invoices i
 where i.invoice_status_id = '20000000-0000-0000-0000-000000000003'
   and i.total > 0
   and not exists (select 1 from public.payments p where p.invoice_id = i.id);
alter table public.payments enable trigger payments_check_invoice_and_total;

alter table public.invoices
  drop constraint if exists invoices_payment_only_when_paid,
  drop constraint if exists invoices_payment_method_not_blank,
  drop constraint if exists invoices_payment_reference_not_blank,
  drop column if exists payment_method,
  drop column if exists payment_reference;
