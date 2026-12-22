# T3C-B116 Payments table, materialized invoice paid_amount, RPCs, and cleaning job payment status

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Invoices currently store a single payment directly on `public.invoices` (`paid_on`, `payment_method`, `payment_reference`) with no `payments` ledger table and no support for partial payments (see [0022](../../docs/architecture/0022-Invoices.md)).
- Creating `public.payments`, trigger-maintained `invoices.paid_amount`, covering/partial indexes, `get_invoice_payments`, payment recording/removal RPCs, and `payment_status` columns/sort/filter on `get_cleaning_jobs` unblocks `T3C-F117`, `T3C-F118`, and `T3C-F119` with **O(1) read performance** (zero runtime `SUM(payments.amount)` aggregations in list/detail queries).

## Facts (verified 2026-12-22)

1. Last migration in `supabase/migrations/`: `0095_extend_effective_period_on_schedule.sql`. Next free numbers: `0096`, `0097`.
2. `supabase/migrations/0078_invoices_billing.sql`:
   - Invoice status IDs (seeded by `supabase/seeds/20_invoice_statuses.sql`): Draft `'20000000-0000-0000-0000-000000000001'`, Sent `'20000000-0000-0000-0000-000000000002'`, Paid `'20000000-0000-0000-0000-000000000003'`, Void `'20000000-0000-0000-0000-000000000004'`.
   - Lines 34-36 add `paid_on`, `payment_method`, `payment_reference` on `public.invoices`, and lines 60-66 add `invoices_paid_matches_status`, `invoices_payment_only_when_paid`, `invoices_payment_method_not_blank`, `invoices_payment_reference_not_blank`.
   - `invoices_block_sent_edits` (lines 150-166) blocks changes to Sent/Paid/Void rows except `invoice_status_id`, `paid_on`, `payment_method`, `payment_reference`, `void_reason`, `updated_at`.
   - `invoices_block_deletes` forbids deleting any invoice.
   - `mark_invoice_paid`, `unmark_invoice_paid`, and `void_invoice` are defined here.
3. `supabase/migrations/0079_invoice_cleaning_jobs.sql` line 44 creates `invoice_cleaning_jobs_cleaning_job_id_idx on public.invoice_cleaning_jobs (cleaning_job_id)`.
4. Latest `get_invoices` is in `supabase/migrations/0081_get_invoices_columns.sql` (9 parameters, returning `total_count` last).
5. Latest `get_invoices_for_cleaning_jobs` is in `supabase/migrations/0080_invoices_ui_helpers.sql` (2 parameters, returning `total_job_count` last).
6. Latest `get_cleaning_jobs` is in `supabase/migrations/0093_get_cleaning_jobs_recurring_sort.sql` (18 parameters, returning `total_count` last).
7. `supabase/seeds/23_invoices.sql` lines 65-75 update seeded invoice `'f1000000-0000-0000-0000-000000000003'` directly to Paid (`715.00` total = `650.00` subtotal + `65.00` GST, `paid_on = '2026-11-10'`, `payment_method = 'Bank transfer'`, `payment_reference = 'EFT-0001'`).
8. `supabase/tests/database/invoices_seed.test.sql` line 47 checks `(paid_on, payment_method)` on `public.invoices`; `supabase/tests/database/invoices.test.sql` lines 383, 410, 520 reference `payment_method` / `payment_reference` on `public.invoices`.
9. `supabase/tests/database/rbac.test.sql` line 55 fails if any table in `public` lacks an `app_permissions` row for all three roles (`Admin`, `User`, `Super Admin`).
10. Last architecture doc in `docs/architecture/`: `0025-Recurring-Cleaning-Jobs.md`. Next free number: `0026`.
11. `src/types/db.ts` lines 84-97 define `CleaningJobListRow` by `Omit<CleaningJobListReturn, ...>`, and `src/features/invoices/api/fetchInvoices.ts` lines 14-25 define `InvoiceListRow` by `Omit<InvoicePageRow, ...>`.
12. `src/features/invoices/pages/InvoiceShow.tsx` lines 192-197, `InvoiceShow.test.tsx` lines 85-86 & 230-231, `InvoiceEdit.test.tsx` lines 60-61, `invoiceToFormValues.test.ts` lines 27-28, and `supabase/functions/render-invoice/index.test.ts` lines 232-233 reference `payment_method` / `payment_reference` on `invoices`.

## Decisions already made (do not reopen)

- **`public.payments` schema:**
  - `id uuid primary key default gen_random_uuid()`
  - `invoice_id uuid not null references public.invoices (id)`
  - `amount numeric(12, 2) not null check (amount > 0)`
  - `paid_on date not null default current_date`
  - `payment_method text null check (payment_method is null or char_length(trim(payment_method)) > 0)`
  - `payment_reference text null check (payment_reference is null or char_length(trim(payment_reference)) > 0)`
  - `note text null check (note is null or char_length(trim(note)) > 0)`
  - `created_at timestamptz not null default now()`
  - Index `payments_invoice_id_idx` on `(invoice_id)`.
  - RLS enabled; Admin and Super Admin read/create/update/delete; User reads only (`app_permissions` for `'payments'`).
- **Move `payment_method` and `payment_reference` from `invoices` to `payments`:**
  - Migration `0096` backfills `payments` from `invoices` (`payment_method`, `payment_reference`) **first**, then drops `invoices_payment_only_when_paid`, `invoices_payment_method_not_blank`, `invoices_payment_reference_not_blank`, and the `payment_method` and `payment_reference` columns from `public.invoices`.
  - `invoices.paid_on` remains on `invoices` (`invoices_paid_matches_status` keeps tying `Paid` status to `paid_on is not null`).
  - `invoices_block_sent_edits` allows `invoice_status_id`, `paid_on`, `paid_amount`, `void_reason`, `updated_at`.
- **Trigger-maintained `invoices.paid_amount` (key read-path optimization):**
  - `public.invoices` adds `paid_amount numeric(12, 2) not null default 0 check (paid_amount >= 0 and paid_amount <= total)`.
  - `invoices_protect_paid_amount` (`BEFORE UPDATE`, `pg_trigger_depth() = 0` check) blocks direct writes to `invoices.paid_amount`; only `payments_sync_invoice_paid_amount` (`AFTER INSERT OR UPDATE OR DELETE` on `public.payments`) updates `invoices.paid_amount`.
  - Result: `get_invoices`, `get_invoices_for_cleaning_jobs`, `get_cleaning_jobs`, `fetchInvoice`, and `record_invoice_payment` read `invoices.paid_amount` directly with **zero `payments` table scans or `SUM()` aggregations**.
- **Covering / partial indexes for `get_cleaning_jobs`:**
  - Replace `invoice_cleaning_jobs_cleaning_job_id_idx` with covering index `invoice_cleaning_jobs_cleaning_job_id_idx on public.invoice_cleaning_jobs (cleaning_job_id) include (invoice_id)`.
  - Add partial covering index `invoices_active_payment_idx on public.invoices (id) include (invoice_number, invoice_status_id, total, paid_amount, invoice_date, updated_at) where invoice_status_id <> '20000000-0000-0000-0000-000000000004'`.
  - Result: `get_cleaning_jobs` resolves every row's payment status via **Index-Only Scans** on the current page only (`where r.pos > v_offset and r.pos <= v_offset + v_size`), and when `p_sort_by <> 'payment_status'` does **zero** payment-status work on unpaged rows (`where p_sort_by = 'payment_status'` short-circuits in `sort_ps`).
- **Trigger `payments_check_invoice_and_total`:**
  - Payments can only be inserted, updated, or deleted while the parent `invoices.invoice_status_id = '...0002'` (`Sent`), locking the parent invoice row `for update` to serialize concurrent payments.
  - Cumulative `sum(payments.amount)` cannot exceed `invoices.total`.
  - Moving a payment to a different `invoice_id` is forbidden (`restrict_violation`).
- **Invoice status & payment column compatibility:**
  - Partial payments keep the invoice in **`Sent`** status (`...0002`) with `invoices.paid_on = null` (satisfying `invoices_paid_matches_status`).
  - Once `paid_amount` reaches `invoices.total` (via `record_invoice_payment` or `mark_invoice_paid`), the invoice transitions `Sent -> Paid` (`...0003`) and sets `invoices.paid_on = p_paid_on`.
  - Migration `0096` backfills one `payments` row for every existing `Paid` invoice (`total > 0`) with `payments_sync_invoice_paid_amount` enabled (so `invoices.paid_amount` populates automatically), and `supabase/seeds/23_invoices.sql` inserts the `payments` row for seeded Paid invoice `...0003` while it is `Sent` before transitioning it to `Paid`.
- **RPCs (all `security invoker`, `authenticated` only):**
  - `get_invoice_payments(p_invoice_id uuid)`: returns `(id, invoice_id, amount, paid_on, payment_method, payment_reference, note, created_at)` ordered chronologically (`paid_on asc, created_at asc, id asc`).
  - `record_invoice_payment(p_invoice_id, p_expected_status_id, p_amount, p_paid_on, p_payment_method, p_payment_reference, p_note)`: records a positive payment `<= remaining_balance`; if cumulative payments equal `total`, transitions invoice to `Paid` and returns the new `payment_id`.
  - `mark_invoice_paid(p_invoice_id, p_expected_status_id, p_paid_on, p_payment_method, p_payment_reference, p_note)`: records the remaining balance (`total - paid_amount`) into `payments` when `> 0`, then transitions to `Paid` (with `paid_on`).
  - `unmark_invoice_paid(...)`: transitions `Paid -> Sent` first (clearing `paid_on`), then deletes all `payments` rows for that invoice (trigger sets `paid_amount = 0`).
  - `delete_invoice_payment(p_payment_id uuid)`: deletes one payment row; if the invoice was `Paid`, moves it back to `Sent` first (clearing `paid_on`).
  - `void_invoice(...)`: rejects (`22023`) if the invoice has any recorded `payments` (`paid_amount > 0` or rows in `payments`).
  - `get_invoices(...)`: adds `paid_amount numeric` before `total_count` (read directly from `invoices.paid_amount`).
  - `get_invoices_for_cleaning_jobs(...)`: adds `paid_amount numeric` after `total_job_count` (read directly from `invoices.paid_amount`).
  - `get_cleaning_jobs(...)`: adds `'payment_status'` to `p_sort_by`, optional trailing parameter `p_payment_statuses text[] default null` (`'no_invoice'`, `'draft'`, `'awaiting_payment'`, `'partial'`, `'paid'`), and 6 columns before `total_count`: `payment_status`, `payment_percent`, `payment_invoice_id`, `payment_invoice_number`, `payment_invoice_total`, `payment_paid_amount`.
- **Backwards compatibility for frontend until `T3C-F117`, `T3C-F118`, and `T3C-F119`:**
  - `src/types/db.ts` omits the 6 new `payment_*` columns from `CleaningJobListRow`, and `src/features/invoices/api/fetchInvoices.ts` omits `paid_amount` from `InvoiceListRow`, so existing frontend code and tests remain green after `pnpm db:reset`.

### Open questions (do not block)

- None.

## Out of scope

- Frontend payment UI (`MarkPaidModal`, `InvoiceShow` payments list, `InvoiceList` partial indicator — covered by `T3C-F117`).
- Cleaning Jobs "Payment Status" column UI (`T3C-F118`) and "Filter by Payment Status" UI (`T3C-F119`).

---

## Steps

### Phase 1: `payments` table, `invoices.paid_amount`, triggers, indexes, and backfill

0. **Baseline & backup check.**
   - Run `git status --short` and verify `supabase/migrations/0095_extend_effective_period_on_schedule.sql` is the latest migration and `docs/architecture/0025-Recurring-Cleaning-Jobs.md` is the latest architecture doc.
   - If running against a persistent database, take a `pg_dump` backup before applying migrations; locally `pnpm db:reset` resets the dev database.
   - **Gate:** `ls supabase/migrations/ | tail -n 3 && ls docs/architecture/ | tail -n 3`
   - **Expect:** `0095_extend_effective_period_on_schedule.sql` is last in `supabase/migrations/` and `0025-Recurring-Cleaning-Jobs.md` is last in `docs/architecture/`.

1. **Create migration `supabase/migrations/0096_payments.sql`.**

```sql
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
  if new.paid_amount is distinct from old.paid_amount and pg_trigger_depth() = 0 then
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
  v_invoice_id uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
  v_new_paid   numeric(12, 2);
  v_total      numeric(12, 2);
  v_status     uuid;
begin
  select coalesce(sum(p.amount), 0)
    into v_new_paid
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
           paid_on = new.paid_on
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
```

2. **Create `supabase/migrations/0097_payment_rpcs_and_list_columns.sql`.**

```sql
-- 0097_payment_rpcs_and_list_columns: payment RPCs (get_invoice_payments, record_invoice_payment,
-- delete_invoice_payment), updated mark_invoice_paid/unmark_invoice_paid/void_invoice, O(1)
-- paid_amount on invoice list RPCs, and index-only payment_status columns/sort on get_cleaning_jobs.

-- 1. List all payments recorded against an invoice, ordered chronologically.
create function public.get_invoice_payments(p_invoice_id uuid)
returns table (
  id                uuid,
  invoice_id        uuid,
  amount            numeric,
  paid_on           date,
  payment_method    text,
  payment_reference text,
  note              text,
  created_at        timestamptz
)
language plpgsql
stable
security invoker
set search_path = public
as $$
begin
  if p_invoice_id is null then
    return;
  end if;

  return query
  select
    p.id,
    p.invoice_id,
    p.amount,
    p.paid_on,
    p.payment_method,
    p.payment_reference,
    p.note,
    p.created_at
  from public.payments p
  where p.invoice_id = p_invoice_id
  order by p.paid_on asc, p.created_at asc, p.id asc;
end;
$$;

revoke execute on function public.get_invoice_payments(uuid) from public, anon;
grant  execute on function public.get_invoice_payments(uuid) to authenticated;


-- 2. Record a partial or settling payment against a Sent invoice.
-- Automatically transitions the invoice to Paid when cumulative payments reach total.
create function public.record_invoice_payment(
  p_invoice_id         uuid,
  p_expected_status_id uuid,
  p_amount             numeric,
  p_paid_on            date,
  p_payment_method     text default null,
  p_payment_reference  text default null,
  p_note               text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_total      numeric(12, 2);
  v_paid       numeric(12, 2);
  v_remaining  numeric(12, 2);
  v_amount     numeric(12, 2);
  v_method     text := nullif(trim(p_payment_method), '');
  v_reference  text := nullif(trim(p_payment_reference), '');
  v_note       text := nullif(trim(p_note), '');
  v_payment_id uuid;
begin
  if not public.has_permission('payments', 'create')
     or not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to record invoice payments' using errcode = '42501';
  end if;

  if p_expected_status_id is distinct from '20000000-0000-0000-0000-000000000002' then
    raise exception 'Only a sent invoice can receive payments' using errcode = '22023';
  end if;

  -- One day of slack, because the user's date can be a day ahead of the database's.
  if p_paid_on is null or p_paid_on > current_date + 1 then
    raise exception 'The paid date is required and cannot be in the future' using errcode = '22023';
  end if;

  if p_amount is null or round(p_amount, 2) <= 0 then
    raise exception 'Payment amount must be greater than 0' using errcode = '22023';
  end if;

  select total, paid_amount
    into v_total, v_paid
    from public.invoices
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id
   for update;

  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  v_remaining := v_total - v_paid;
  if v_remaining <= 0 then
    raise exception 'This invoice is already fully paid' using errcode = '22023';
  end if;

  v_amount := round(p_amount, 2);

  if v_amount > v_remaining then
    raise exception 'Payment amount (%) exceeds the remaining balance (%)', v_amount, v_remaining
      using errcode = '22023';
  end if;

  -- Inserting into payments triggers payments_sync_invoice_paid_amount, which updates
  -- invoices.paid_amount and automatically transitions Sent -> Paid when v_paid + v_amount = v_total.
  insert into public.payments (
    invoice_id, amount, paid_on, payment_method, payment_reference, note
  ) values (
    p_invoice_id, v_amount, p_paid_on, v_method, v_reference, v_note
  )
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

revoke execute on function public.record_invoice_payment(uuid, uuid, numeric, date, text, text, text) from public, anon;
grant  execute on function public.record_invoice_payment(uuid, uuid, numeric, date, text, text, text) to authenticated;


-- 3. Mark a Sent invoice fully paid (records remaining balance into payments when > 0).
drop function if exists public.mark_invoice_paid(uuid, uuid, date, text, text);

create function public.mark_invoice_paid(
  p_invoice_id         uuid,
  p_expected_status_id uuid,
  p_paid_on            date,
  p_payment_method     text default null,
  p_payment_reference  text default null,
  p_note               text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_total     numeric(12, 2);
  v_paid      numeric(12, 2);
  v_remaining numeric(12, 2);
  v_method    text := nullif(trim(p_payment_method), '');
  v_reference text := nullif(trim(p_payment_reference), '');
  v_note      text := nullif(trim(p_note), '');
begin
  if not public.has_permission('invoices', 'update')
     or not public.has_permission('payments', 'create') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is distinct from '20000000-0000-0000-0000-000000000002' then
    raise exception 'Only a sent invoice can be marked paid' using errcode = '22023';
  end if;
  -- One day of slack, because the user's date can be a day ahead of the database's.
  if p_paid_on is null or p_paid_on > current_date + 1 then
    raise exception 'The paid date is required and cannot be in the future' using errcode = '22023';
  end if;

  select total, paid_amount
    into v_total, v_paid
    from public.invoices
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id
   for update;

  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  v_remaining := v_total - v_paid;

  if v_remaining > 0 then
    insert into public.payments (
      invoice_id, amount, paid_on, payment_method, payment_reference, note
    ) values (
      p_invoice_id, v_remaining, p_paid_on, v_method, v_reference, v_note
    );
  else
    update public.invoices
       set invoice_status_id = '20000000-0000-0000-0000-000000000003',
           paid_on = p_paid_on
     where id = p_invoice_id;
  end if;
end;
$$;

revoke execute on function public.mark_invoice_paid(uuid, uuid, date, text, text, text) from public, anon;
grant  execute on function public.mark_invoice_paid(uuid, uuid, date, text, text, text) to authenticated;


-- 4. Paid back to Sent, clearing paid_on and all recorded payment rows.
create or replace function public.unmark_invoice_paid(
  p_invoice_id         uuid,
  p_expected_status_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('invoices', 'update')
     or not public.has_permission('payments', 'delete') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is distinct from '20000000-0000-0000-0000-000000000003' then
    raise exception 'Only a paid invoice can be unmarked' using errcode = '22023';
  end if;

  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000002',
         paid_on = null
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id;

  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  delete from public.payments where invoice_id = p_invoice_id;
end;
$$;


-- 5. Remove one payment row; if the invoice was Paid, move it back to Sent first.
create function public.delete_invoice_payment(p_payment_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_invoice_id uuid;
  v_status_id  uuid;
begin
  if not public.has_permission('payments', 'delete')
     or not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to remove invoice payments' using errcode = '42501';
  end if;

  select p.invoice_id, i.invoice_status_id
    into v_invoice_id, v_status_id
    from public.payments p
    join public.invoices i on i.id = p.invoice_id
   where p.id = p_payment_id
   for update of p, i;

  if not found then
    raise exception 'That payment no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  if v_status_id not in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003') then
    raise exception 'Payments on this invoice status cannot be removed' using errcode = '22023';
  end if;

  if v_status_id = '20000000-0000-0000-0000-000000000003' then
    update public.invoices
       set invoice_status_id = '20000000-0000-0000-0000-000000000002',
           paid_on = null
     where id = v_invoice_id;
  end if;

  delete from public.payments where id = p_payment_id;
end;
$$;

revoke execute on function public.delete_invoice_payment(uuid) from public, anon;
grant  execute on function public.delete_invoice_payment(uuid) to authenticated;


-- 6. Refuse to void a Sent invoice that still has recorded payments.
create or replace function public.void_invoice(
  p_invoice_id         uuid,
  p_expected_status_id uuid,
  p_reason             text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_paid numeric(12, 2);
begin
  if not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is null
     or p_expected_status_id not in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002') then
    raise exception 'Only a draft or sent invoice can be voided' using errcode = '22023';
  end if;

  select paid_amount
    into v_paid
    from public.invoices
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id
   for update;

  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  if v_paid > 0 or exists (select 1 from public.payments where invoice_id = p_invoice_id) then
    raise exception 'Cannot void an invoice that has recorded payments. Remove the payments first.'
      using errcode = '22023';
  end if;

  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000004',
         void_reason = nullif(trim(p_reason), '')
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id;
end;
$$;


-- 7. get_invoices gains paid_amount directly from invoices.paid_amount (no payments join).
drop function if exists public.get_invoices(text, uuid[], boolean, text, text, integer, integer, uuid[], uuid[]);

create function public.get_invoices(
  p_search       text      default null,
  p_status_ids   uuid[]    default null,
  p_include_void boolean   default false,
  p_sort_by      text      default 'date',
  p_sort_dir     text      default 'desc',
  p_page         integer   default 1,
  p_page_size    integer   default 10,
  p_issuer_ids   uuid[]    default null,
  p_bill_to_ids  uuid[]    default null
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
  issued_by_color  text,
  bill_to_color    text,
  linked_jobs      jsonb,
  paid_amount      numeric,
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
  if p_sort_by is null or p_sort_by not in ('date', 'number', 'client', 'issuer', 'total', 'status') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;
  if p_payment_statuses is not null and exists (
    select 1
      from unnest(p_payment_statuses) as ps
     where ps is null or ps not in ('no_invoice', 'draft', 'awaiting_payment', 'partial', 'paid')
  ) then
    raise exception 'invalid payment status filter' using errcode = '22023';
  end if;

  return query
  with filtered as (
    select i.id, i.invoice_number, i.invoice_date, i.due_date,
           coalesce(c.name, bc.name) as bill_to_name,
           case when i.client_id is not null then 'client' else 'company' end as bill_to_kind,
           ic.name as issued_by_name,
           i.total, i.paid_amount, i.invoice_status_id as status_id, s.name as status_name, i.paid_on, i.updated_at,
           ic.color_motif as issued_by_color,
           bc.color_motif as bill_to_color
    from public.invoices i
    join public.invoice_statuses s on s.id = i.invoice_status_id
    join public.companies ic on ic.id = i.issued_by_company_id
    left join public.clients c on c.id = i.client_id
    left join public.companies bc on bc.id = i.bill_to_company_id
    where (coalesce(cardinality(p_status_ids), 0) = 0 or i.invoice_status_id = any (p_status_ids))
      and (coalesce(cardinality(p_issuer_ids), 0) = 0 or i.issued_by_company_id = any (p_issuer_ids))
      and (
        coalesce(cardinality(p_bill_to_ids), 0) = 0
        or i.client_id = any (p_bill_to_ids)
        or i.bill_to_company_id = any (p_bill_to_ids)
      )
      and (coalesce(p_include_void, false)
           or i.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
           or i.invoice_status_id = any (coalesce(p_status_ids, array[]::uuid[])))
      and not exists (
        select 1
        from unnest(v_words) as w
        where strpos(lower(i.invoice_number), w) = 0
          and strpos(lower(coalesce(c.name, bc.name)), w) = 0
          and not exists (
            select 1
              from public.invoice_cleaning_jobs sicj
              join public.cleaning_jobs sj on sj.id = sicj.cleaning_job_id
              join public.clients sjc on sjc.id = sj.client_id
             where sicj.invoice_id = i.id
               and strpos(lower(sjc.name), w) > 0
          )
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
          case when p_sort_by = 'issuer' and p_sort_dir = 'asc'   then lower(f.issued_by_name) end asc  nulls last,
          case when p_sort_by = 'issuer' and p_sort_dir = 'desc'  then lower(f.issued_by_name) end desc nulls last,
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
         f.total, f.status_id, f.status_name, f.paid_on, f.updated_at,
         f.issued_by_color, f.bill_to_color,
         (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'schedule', j.schedule, 'client_name', jc.name)
                                   order by j.schedule, j.id), '[]'::jsonb)
            from public.invoice_cleaning_jobs icj
            join public.cleaning_jobs j on j.id = icj.cleaning_job_id
            join public.clients jc on jc.id = j.client_id
           where icj.invoice_id = f.id),
         f.paid_amount,
         r.total_count
  from ranked r
  join filtered f on f.id = r.id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

revoke execute on function public.get_invoices(text, uuid[], boolean, text, text, integer, integer, uuid[], uuid[]) from public, anon;
grant  execute on function public.get_invoices(text, uuid[], boolean, text, text, integer, integer, uuid[], uuid[]) to authenticated;


-- 8. get_invoices_for_cleaning_jobs gains paid_amount directly from invoices.paid_amount.
drop function if exists public.get_invoices_for_cleaning_jobs(uuid[], boolean);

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
  cleaning_job_ids uuid[],
  total_job_count  integer,
  paid_amount      numeric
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
    array_agg(distinct icj.cleaning_job_id order by icj.cleaning_job_id) as cleaning_job_ids,
    (select count(*)::integer from public.invoice_cleaning_jobs all_icj where all_icj.invoice_id = i.id) as total_job_count,
    i.paid_amount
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
    i.paid_amount,
    i.invoice_status_id,
    s.name
  order by i.invoice_date desc, i.invoice_number desc, i.id;
end;
$$;

revoke execute on function public.get_invoices_for_cleaning_jobs(uuid[], boolean) from public, anon;
grant  execute on function public.get_invoices_for_cleaning_jobs(uuid[], boolean) to authenticated;


-- 9. get_cleaning_jobs gains payment_status sort & filter (evaluated once per row ONLY when
-- sorting or filtering by payment_status) and 6 payment status display columns via Index-Only Scans.
drop function if exists public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[]);

create function public.get_cleaning_jobs(
  p_cleaner_ids         uuid[]    default null,
  p_company_ids         uuid[]    default null,
  p_client_ids          uuid[]    default null,
  p_cleaning_type_ids   uuid[]    default null,
  p_cleaning_status_ids uuid[]    default null,
  p_feedback_search     text      default null,
  p_ratings             integer[] default null,
  p_date_range          text      default null,
  p_date_from           date      default null,
  p_date_to             date      default null,
  p_time_zone           text      default 'America/Edmonton',
  p_sort_by             text      default 'schedule',
  p_sort_dir            text      default 'desc',
  p_page                integer   default 1,
  p_page_size           integer   default 10,
  p_search              text      default null,
  p_uninvoiced_only     boolean   default false,
  p_recurring_type_ids  uuid[]    default null,
  p_payment_statuses    text[]    default null
)
returns table (
  id                     uuid,
  schedule               timestamptz,
  rate                   numeric,
  pets                   text,
  description            text,
  status_name            text,
  client_id              uuid,
  client_name            text,
  company_id             uuid,
  company_name           text,
  company_color          text,
  status_color           text,
  address                text,
  contact_no             text,
  whatsapp               text,
  messenger_link         text,
  cleaners               jsonb,
  cleaning_types         jsonb,
  feedbacks              jsonb,
  avg_rating             numeric,
  status_id              uuid,
  recurring_type_id      uuid,
  recurring_type_name    text,
  recurring_type_color   text,
  payment_status         text,
  payment_percent        integer,
  payment_invoice_id     uuid,
  payment_invoice_number text,
  payment_invoice_total  numeric,
  payment_paid_amount    numeric,
  total_count            bigint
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
  v_search text := nullif(trim(p_feedback_search), '');
  v_any    text := nullif(trim(p_search), '');
  v_tz     text := coalesce(p_time_zone, 'America/Edmonton');
  v_today  timestamp;
  v_from   timestamptz;
  v_to     timestamptz;
begin
  if p_sort_by is null or p_sort_by not in ('schedule', 'client', 'status', 'cleaning_type', 'recurring_type', 'payment_status', 'rating', 'rate') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;
  if p_payment_statuses is not null and exists (
    select 1
      from unnest(p_payment_statuses) as ps
     where ps is null or ps not in ('no_invoice', 'draft', 'awaiting_payment', 'partial', 'paid')
  ) then
    raise exception 'invalid payment status filter' using errcode = '22023';
  end if;

  if not public.is_valid_time_zone(v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  v_today := date_trunc('day', now() at time zone v_tz);
  if p_date_range is not null then
    case p_date_range
      when 'next_month' then
        v_from := (date_trunc('month', v_today) + interval '1 month') at time zone v_tz;
        v_to   := (date_trunc('month', v_today) + interval '2 months') at time zone v_tz;
      when 'current_week' then
        v_from := date_trunc('week', v_today) at time zone v_tz;
        v_to   := (date_trunc('week', v_today) + interval '7 days') at time zone v_tz;
      when 'current_month' then
        v_from := date_trunc('month', v_today) at time zone v_tz;
        v_to   := (date_trunc('month', v_today) + interval '1 month') at time zone v_tz;
      when 'last_3_months' then
        v_from := (v_today - interval '3 months') at time zone v_tz;
        v_to   := (v_today + interval '1 day') at time zone v_tz;
      when 'last_6_months' then
        v_from := (v_today - interval '6 months') at time zone v_tz;
        v_to   := (v_today + interval '1 day') at time zone v_tz;
      when 'custom' then
        if p_date_from is not null and p_date_to is not null and p_date_from > p_date_to then
          raise exception 'date range starts after it ends' using errcode = '22023';
        end if;
        v_from := p_date_from::timestamp at time zone v_tz;
        v_to   := (p_date_to + 1)::timestamp at time zone v_tz;
      else
        raise exception 'invalid date range: %', p_date_range using errcode = '22023';
    end case;
  end if;

  return query
  with ranked as (
    select
      j.id,
      count(*) over () as total_count,
      row_number() over (
        order by
          case when p_sort_by = 'schedule' and p_sort_dir = 'asc'  then j.schedule end asc  nulls last,
          case when p_sort_by = 'schedule' and p_sort_dir = 'desc' then j.schedule end desc nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'asc'  then lower(c.name) end asc  nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'desc' then lower(c.name) end desc nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'asc'  then s.sort_order end asc  nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'desc' then s.sort_order end desc nulls last,
          case when p_sort_by = 'cleaning_type' and p_sort_dir = 'asc' then (
            select string_agg(ct.name, ', ' order by ct.name)
            from public.cleaning_job_cleaning_types jct
            join public.cleaning_types ct on ct.id = jct.cleaning_type_id
            where jct.cleaning_job_id = j.id) end asc nulls last,
          case when p_sort_by = 'cleaning_type' and p_sort_dir = 'desc' then (
            select string_agg(ct.name, ', ' order by ct.name)
            from public.cleaning_job_cleaning_types jct
            join public.cleaning_types ct on ct.id = jct.cleaning_type_id
            where jct.cleaning_job_id = j.id) end desc nulls last,
          case when p_sort_by = 'recurring_type' and p_sort_dir = 'asc'  then rt.sort_order end asc  nulls last,
          case when p_sort_by = 'recurring_type' and p_sort_dir = 'desc' then rt.sort_order end desc nulls last,
          case when p_sort_by = 'payment_status' and p_sort_dir = 'asc'  then sort_ps.rank end asc  nulls first,
          case when p_sort_by = 'payment_status' and p_sort_dir = 'desc' then sort_ps.rank end desc nulls last,
          case when p_sort_by = 'rate' and p_sort_dir = 'asc'  then j.rate end asc  nulls last,
          case when p_sort_by = 'rate' and p_sort_dir = 'desc' then j.rate end desc nulls last,
          case when p_sort_by = 'rating' and p_sort_dir = 'asc' then (
            select avg(f.rating) from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id) end asc nulls last,
          case when p_sort_by = 'rating' and p_sort_dir = 'desc' then (
            select avg(f.rating) from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id) end desc nulls last,
          j.schedule desc,
          j.id
      ) as pos
    from public.cleaning_jobs j
    join public.clients c on c.id = j.client_id
    join public.cleaning_statuses s on s.id = j.cleaning_status_id
    left join public.recurring_cleaning_jobs rj on rj.cleaning_job_id = j.id
    left join public.recurring_types rt on rt.id = rj.recurring_type_id
    left join lateral (
      select
        case
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 'draft'
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000003'
               or (inv.total > 0 and inv.paid_amount >= inv.total) then 'paid'
          when inv.paid_amount > 0 then 'partial'
          else 'awaiting_payment'
        end as status,
        case
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 100
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000003'
               or (inv.total > 0 and inv.paid_amount >= inv.total) then 400
          when inv.paid_amount > 0 and inv.total > 0
            then 200 + greatest(1, least(99, round(inv.paid_amount / inv.total * 100)::integer))
          else 200
        end as rank
      from public.invoice_cleaning_jobs icj
      join public.invoices inv on inv.id = icj.invoice_id
      where (p_sort_by = 'payment_status' or coalesce(cardinality(p_payment_statuses), 0) > 0)
        and icj.cleaning_job_id = j.id
        and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
      order by
        case inv.invoice_status_id
          when '20000000-0000-0000-0000-000000000003' then 1
          when '20000000-0000-0000-0000-000000000002' then 2
          else 3
        end,
        inv.invoice_date desc,
        inv.updated_at desc
      limit 1
    ) sort_ps on true
    where (v_from is null or j.schedule >= v_from)
      and (v_to is null or j.schedule < v_to)
      and (coalesce(cardinality(p_client_ids), 0) = 0 or j.client_id = any (p_client_ids))
      and (coalesce(cardinality(p_company_ids), 0) = 0 or c.company_id = any (p_company_ids))
      and (coalesce(cardinality(p_cleaner_ids), 0) = 0 or exists (
            select 1 from public.cleaning_job_assignments a
            where a.cleaning_job_id = j.id and a.cleaner_id = any (p_cleaner_ids)))
      and (coalesce(cardinality(p_cleaning_status_ids), 0) = 0
           or j.cleaning_status_id = any (p_cleaning_status_ids))
      and (coalesce(cardinality(p_cleaning_type_ids), 0) = 0 or exists (
            select 1 from public.cleaning_job_cleaning_types jct
            where jct.cleaning_job_id = j.id and jct.cleaning_type_id = any (p_cleaning_type_ids)))
      and (coalesce(cardinality(p_recurring_type_ids), 0) = 0
           or rj.recurring_type_id = any (p_recurring_type_ids))
      and (coalesce(cardinality(p_payment_statuses), 0) = 0
           or coalesce(sort_ps.status, 'no_invoice') = any (p_payment_statuses))
      and (not coalesce(p_uninvoiced_only, false) or not exists (
            select 1
              from public.invoice_cleaning_jobs icj
              join public.invoices inv on inv.id = icj.invoice_id
             where icj.cleaning_job_id = j.id
               and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'))
      and (v_any is null or strpos(lower(coalesce(j.pets, '')), lower(v_any)) > 0
           or strpos(lower(coalesce(j.description, '')), lower(v_any)) > 0
           or exists (
             select 1 from public.properties pr
              where pr.id = j.property_id
                and (strpos(lower(pr.address_line_1), lower(v_any)) > 0
                  or strpos(lower(coalesce(pr.address_line_2, '')), lower(v_any)) > 0
                  or strpos(lower(pr.city), lower(v_any)) > 0
                  or strpos(lower(pr.province_state), lower(v_any)) > 0
                  or strpos(lower(pr.postal_code), lower(v_any)) > 0))
           or exists (
             select 1 from public.cleaning_feedbacks f
              where f.cleaning_job_id = j.id
                and strpos(lower(coalesce(f.feedback, '')), lower(v_any)) > 0))
      and (v_search is null or exists (
            select 1 from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id
              and strpos(lower(f.feedback), lower(v_search)) > 0))
      and (coalesce(cardinality(p_ratings), 0) = 0 or exists (
            select 1 from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id and f.rating = any (p_ratings)))
  )
  select
    j.id,
    j.schedule,
    j.rate,
    j.pets,
    j.description,
    s.name,
    c.id,
    c.name,
    co.id,
    co.name,
    co.color_motif,
    s.color_motif,
    public.get_complete_address_for_property_id(j.property_id),
    nullif(btrim(k.contact_no), ''),
    nullif(btrim(k.whatsapp), ''),
    nullif(btrim(k.messenger_link), ''),
    (select coalesce(jsonb_agg(jsonb_build_object('cleaner_id', g.cleaner_id, 'full_name', g.full_name)
                              order by g.full_name), '[]'::jsonb)
       from public.get_cleaners_for_cleaning_job_id(j.id) g),
    (select coalesce(jsonb_agg(jsonb_build_object('id', ct.id, 'name', ct.name, 'color', ct.color_motif)
                              order by ct.name), '[]'::jsonb)
       from public.cleaning_job_cleaning_types jct
       join public.cleaning_types ct on ct.id = jct.cleaning_type_id
      where jct.cleaning_job_id = j.id),
    (select coalesce(jsonb_agg(jsonb_build_object('rating', f.rating, 'feedback', f.feedback,
                                                  'created_at', f.created_at)
                              order by f.created_at desc, f.id), '[]'::jsonb)
       from public.get_client_feedbacks_for_cleaning_job_id(j.id) f),
    (select round(avg(f.rating), 1) from public.cleaning_feedbacks f
      where f.cleaning_job_id = j.id),
    j.cleaning_status_id,
    rj.recurring_type_id,
    rt.name,
    rt.color_motif,
    case
      when pi.id is null then 'no_invoice'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 'draft'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000003'
           or (pi.total > 0 and pi.paid_amount >= pi.total) then 'paid'
      when pi.paid_amount > 0 then 'partial'
      else 'awaiting_payment'
    end as payment_status,
    case
      when pi.id is null or pi.invoice_status_id = '20000000-0000-0000-0000-000000000001' then null
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000003'
           or (pi.total > 0 and pi.paid_amount >= pi.total) then 100
      when pi.paid_amount > 0 and pi.total > 0
        then greatest(1, least(99, round(pi.paid_amount / pi.total * 100)::integer))
      else 0
    end as payment_percent,
    pi.id as payment_invoice_id,
    pi.invoice_number as payment_invoice_number,
    pi.total as payment_invoice_total,
    pi.paid_amount as payment_paid_amount,
    r.total_count
  from ranked r
  join public.cleaning_jobs j on j.id = r.id
  join public.clients c on c.id = j.client_id
  join public.companies co on co.id = c.company_id
  join public.cleaning_statuses s on s.id = j.cleaning_status_id
  left join public.contacts k on k.id = j.contact_id
  left join public.recurring_cleaning_jobs rj on rj.cleaning_job_id = j.id
  left join public.recurring_types rt on rt.id = rj.recurring_type_id
  left join lateral (
    select
      inv.id,
      inv.invoice_number,
      inv.invoice_status_id,
      inv.total,
      inv.paid_amount
    from public.invoice_cleaning_jobs icj
    join public.invoices inv on inv.id = icj.invoice_id
    where icj.cleaning_job_id = j.id
      and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
    order by
      case inv.invoice_status_id
        when '20000000-0000-0000-0000-000000000003' then 1
        when '20000000-0000-0000-0000-000000000002' then 2
        else 3
      end,
      inv.invoice_date desc,
      inv.updated_at desc
    limit 1
  ) pi on true
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

revoke execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]) from public, anon;
grant  execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]) to authenticated;
```

3. **Update `supabase/seeds/23_invoices.sql` so the seeded Paid invoice records its payment in `public.payments` before transitioning to Paid.**
   - Find (anchor line `-- 3. Move them on: 02 and 03 are sent, 03 is paid, 04 is sent then voided. 01 stays a draft.`):
```sql
-- 3. Move them on: 02 and 03 are sent, 03 is paid, 04 is sent then voided. 01 stays a draft.
update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000002'  -- Sent
 where id in ('f1000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000003', 'f1000000-0000-0000-0000-000000000004')
   and invoice_status_id = '20000000-0000-0000-0000-000000000001';  -- Draft

update public.invoices
   set invoice_status_id = '20000000-0000-0000-0000-000000000003',  -- Paid
       paid_on = '2026-11-10', payment_method = 'Bank transfer', payment_reference = 'EFT-0001'
 where id = 'f1000000-0000-0000-0000-000000000003'
   and invoice_status_id = '20000000-0000-0000-0000-000000000002';  -- Sent
```
   - Replace with:
```sql
-- 3. Move them on: 02 and 03 are sent, 03 records its full payment and becomes paid, 04 is sent then voided. 01 stays a draft.
update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000002'  -- Sent
 where id in ('f1000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000003', 'f1000000-0000-0000-0000-000000000004')
   and invoice_status_id = '20000000-0000-0000-0000-000000000001';  -- Draft

insert into public.payments (id, invoice_id, amount, paid_on, payment_method, payment_reference)
select 'f2000000-0000-0000-0000-000000000001'::uuid, i.id, i.total, '2026-11-10'::date, 'Bank transfer', 'EFT-0001'
  from public.invoices i
 where i.id = 'f1000000-0000-0000-0000-000000000003'
   and i.invoice_status_id = '20000000-0000-0000-0000-000000000002'  -- Sent
on conflict (id) do nothing;

update public.invoices
   set invoice_status_id = '20000000-0000-0000-0000-000000000003',  -- Paid
       paid_on = '2026-11-10'
 where id = 'f1000000-0000-0000-0000-000000000003'
   and invoice_status_id = '20000000-0000-0000-0000-000000000002';  -- Sent
```

4. **Update `supabase/tests/database/invoices_seed.test.sql` to verify the seeded payment row and materialized `paid_amount`.**
   - Find (anchor line `select plan(9);`):
```sql
select plan(9);
```
     Replace with:
```sql
select plan(10);
```
   - Find (anchor line `  (select (paid_on, payment_method)::text from public.invoices where id = 'f1000000-0000-0000-0000-000000000003'),`):
```sql
select is(
  (select (paid_on, payment_method)::text from public.invoices where id = 'f1000000-0000-0000-0000-000000000003'),
  '(2026-11-10,"Bank transfer")',
  'the paid invoice has its payment details'
);
```
     Replace with:
```sql
select is(
  (select (i.paid_on, p.payment_method, p.payment_reference)::text
     from public.invoices i
     join public.payments p on p.invoice_id = i.id
    where i.id = 'f1000000-0000-0000-0000-000000000003'),
  '(2026-11-10,"Bank transfer",EFT-0001)',
  'the paid invoice has its paid_on and payment row details'
);
```
   - Find (anchor line `select * from finish();`):
```sql
select * from finish();
```
     Replace with:
```sql
select is(
  (select (paid_amount, (select sum(p.amount) from public.payments p where p.invoice_id = i.id))::text
     from public.invoices i
    where i.id = 'f1000000-0000-0000-0000-000000000003'),
  '(715.00,715.00)',
  'the seeded paid invoice has a matching payment and materialized paid_amount'
);

select * from finish();
```

5. **Update `supabase/tests/database/invoices.test.sql` where `payment_method` / `payment_reference` moved from `invoices` to `payments`.**
   - Find (anchor line `  (select (invoice_status_id, paid_on = current_date, payment_method, payment_reference)::text from public.invoices where invoice_number = 'TC-20261201-01'),`):
```sql
select is(
  (select (invoice_status_id, paid_on = current_date, payment_method, payment_reference)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(20000000-0000-0000-0000-000000000003,t,"Bank transfer",REF-1)',
  'marking paid sets the status and the payment details'
);
```
     Replace with:
```sql
select is(
  (select (i.invoice_status_id, i.paid_on = current_date, p.payment_method, p.payment_reference)::text
     from public.invoices i
     join public.payments p on p.invoice_id = i.id
    where i.invoice_number = 'TC-20261201-01'),
  '(20000000-0000-0000-0000-000000000003,t,"Bank transfer",REF-1)',
  'marking paid sets the status, paid_on, and payment row details'
);
```
   - Find (anchor line `  (select (invoice_status_id, paid_on, payment_method, payment_reference)::text from public.invoices where invoice_number = 'TC-20261201-01'),`):
```sql
select is(
  (select (invoice_status_id, paid_on, payment_method, payment_reference)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(20000000-0000-0000-0000-000000000002,,,)',
  'unmarking sets Sent and clears the payment details'
);
```
     Replace with:
```sql
select is(
  (select (invoice_status_id, paid_on, paid_amount)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(20000000-0000-0000-0000-000000000002,,0.00)',
  'unmarking sets Sent and clears paid_on and paid_amount'
);
```
   - Find (anchor line `  $$update public.invoices set payment_method = 'Cash' where id = 'c9000000-0000-0000-0000-000000000001'$$,`):
```sql
select throws_ok(
  $$update public.invoices set payment_method = 'Cash' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23514',
  null,
  'payment details need a paid date'
);
```
     Replace with:
```sql
select throws_ok(
  $$update public.invoices set paid_on = current_date where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23514',
  null,
  'paid_on requires Paid status'
);
```

6. **Run `pnpm db:reset` and keep existing frontend files compiling cleanly until `T3C-F117` and `T3C-F119`:**
   - First run `pnpm db:reset`.
   - Update `src/types/db.ts` (anchor line `  | 'recurring_type_color'`):
     Find:
```ts
  | 'recurring_type_name'
  | 'recurring_type_color'
> & {
```
     Replace with:
```ts
  | 'recurring_type_name'
  | 'recurring_type_color'
  | 'payment_status'
  | 'payment_percent'
  | 'payment_invoice_id'
  | 'payment_invoice_number'
  | 'payment_invoice_total'
  | 'payment_paid_amount'
> & {
```
   - Update `src/features/invoices/api/fetchInvoices.ts` (anchor line `export type InvoiceListRow = Omit<`):
     Find:
```ts
export type InvoiceListRow = Omit<
  InvoicePageRow,
  'total_count' | 'due_date' | 'paid_on' | 'bill_to_color' | 'linked_jobs'
> & {
```
     Replace with:
```ts
export type InvoiceListRow = Omit<
  InvoicePageRow,
  'total_count' | 'due_date' | 'paid_on' | 'bill_to_color' | 'linked_jobs' | 'paid_amount'
> & {
```
   - Update `src/features/invoices/pages/InvoiceShow.tsx` temporarily so it builds without `invoice.payment_method` / `invoice.payment_reference` until `T3C-F117` replaces that block with `<InvoicePaymentsSection>`:
     Find (anchor line `                    <Descriptions.Item label="Method">`):
```tsx
                    <Descriptions.Item label="Method">
                      {invoice.payment_method ?? '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Reference">
                      {invoice.payment_reference ?? '-'}
                    </Descriptions.Item>
```
     Replace with:
```tsx
                    <Descriptions.Item label="Paid amount">
                      {formatCad(invoice.paid_amount)}
                    </Descriptions.Item>
```
   - Update test fixtures in `InvoiceShow.test.tsx`, `InvoiceEdit.test.tsx`, `invoiceToFormValues.test.ts`, and `supabase/functions/render-invoice/index.test.ts`:
     - In `src/features/invoices/pages/InvoiceShow.test.tsx`:
       Find (anchor line `  paid_on: null,`):
```ts
  paid_on: null,
  payment_method: null,
  payment_reference: null,
```
       Replace with:
```ts
  paid_on: null,
  paid_amount: 0,
```
       Find (anchor line `        payment_method: 'Cheque',`):
```tsx
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        invoice_status_id: PAID_STATUS_ID,
        paid_on: '2026-12-05',
        payment_method: 'Cheque',
        payment_reference: '1042',
      },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Payment')).toBeInTheDocument()
    const paidOn = screen.getByText('Paid on').closest('tr')
    expect(paidOn).not.toBeNull()
    expect(within(paidOn as HTMLElement).getByText('Dec 5, 2026')).toBeInTheDocument()
    expect(screen.getByText('Cheque')).toBeInTheDocument()
    expect(screen.getByText('1042')).toBeInTheDocument()
```
       Replace with:
```tsx
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        invoice_status_id: PAID_STATUS_ID,
        paid_on: '2026-12-05',
        paid_amount: 210,
      },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Payment')).toBeInTheDocument()
    const paidOn = screen.getByText('Paid on').closest('tr')
    expect(paidOn).not.toBeNull()
    expect(within(paidOn as HTMLElement).getByText('Dec 5, 2026')).toBeInTheDocument()
    expect(screen.getByText('Paid amount')).toBeInTheDocument()
```
     - In `src/features/invoices/pages/InvoiceEdit.test.tsx`:
       Find (anchor line `  paid_on: null,`):
```ts
  paid_on: null,
  payment_method: null,
  payment_reference: null,
```
       Replace with:
```ts
  paid_on: null,
  paid_amount: 0,
```
     - In `src/features/invoices/utils/invoiceToFormValues.test.ts`:
       Find (anchor line `  paid_on: null,`):
```ts
  paid_on: null,
  payment_method: null,
  payment_reference: null,
```
       Replace with:
```ts
  paid_on: null,
  paid_amount: 0,
```
     - In `supabase/functions/render-invoice/index.test.ts`:
       Find (anchor line `      payment_method: 'Cash',`):
```ts
      paid_on: '2026-12-05',
      payment_method: 'Cash',
      payment_reference: null,
```
       Replace with:
```ts
      paid_on: '2026-12-05',
      paid_amount: 210,
```
   - **Gate (Phase 1):** `pnpm db:reset && pnpm typecheck && pnpm test:db && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`
   - **Expect:** `src/types/database.types.ts` includes `payments` (with `payment_method`, `payment_reference`, `note`), `invoices.paid_amount` (and no `payment_method`/`payment_reference` on `invoices`), `get_invoice_payments`, `record_invoice_payment`, `delete_invoice_payment`, `paid_amount` on `get_invoices` / `get_invoices_for_cleaning_jobs`, and `payment_*` on `get_cleaning_jobs`; `typecheck`, `vitest`, and `pnpm test:db` all pass.

---

### Phase 2: pgTAP test suite for `payments`, materialized sync, RPCs, and cleaning job payment statuses

7. **Create `supabase/tests/database/payments.test.sql`.**

```sql
-- pgTAP: payments table, RLS, triggers, materialized invoices.paid_amount, payment RPCs,
-- get_invoices paid_amount, and get_cleaning_jobs payment_status columns & sorting (T3C-B116).
-- Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(55);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture rows as table owner.
insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'Test Co');
update public.company_billing_details set gst_percent = 5, invoice_email = 'billing@test.local'
 where company_id = 'c0000000-0000-0000-0000-000000000001';
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Pay Client');
insert into public.property_types (id, name) values
  ('c5000000-0000-0000-0000-000000000001', 'Test House');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
-- Three jobs for Pay Client: j1 (uninvoiced/voided), j2 (draft), j3 (sent/partial/paid).
insert into public.cleaning_jobs (id, schedule, client_id, property_id, est_hours, cleaners_needed, rate) values
  ('c3000000-0000-0000-0000-000000000001', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 100.00),
  ('c3000000-0000-0000-0000-000000000002', '2026-12-02 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 100.00),
  ('c3000000-0000-0000-0000-000000000003', '2026-12-03 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 200.00);
insert into public.invoice_templates (id, company_id, template, draft) values
  ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', false);

-- 1-3: RLS, permissions, and removed columns on invoices.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.payments'::regclass),
  'payments has RLS enabled'
);
select is(
  (select count(*) from public.app_permissions where resource = 'payments'),
  3::bigint,
  'payments has an app_permissions row for each role'
);
select ok(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'invoices'
       and column_name in ('payment_method', 'payment_reference')
  ),
  'payment_method and payment_reference were moved off public.invoices'
);

-- 4-5: anon blocked.
set local role anon;
select throws_ok(
  $$select count(*) from public.payments$$,
  '42501', null, 'anon is denied select on payments'
);
select throws_ok(
  $$select * from public.get_invoice_payments('00000000-0000-0000-0000-000000000000')$$,
  '42501', null, 'anon is denied get_invoice_payments'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- Create three invoices: inv1 (Draft on j1, later voided), inv2 (Draft on j2), inv3 (Sent on j3, total $210.00).
select set_config(
  'test.inv1',
  public.save_invoice(
    null, null,
    'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null,
    'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
    '[{"description": "Job 1", "quantity": 1, "unit_price": 100}]'::jsonb,
    null, array['c3000000-0000-0000-0000-000000000001']::uuid[]
  )::text,
  true
);
select set_config(
  'test.inv2',
  public.save_invoice(
    null, null,
    'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null,
    'c8000000-0000-0000-0000-000000000001', '2026-12-02', null, null,
    '[{"description": "Job 2", "quantity": 1, "unit_price": 100}]'::jsonb,
    null, array['c3000000-0000-0000-0000-000000000002']::uuid[]
  )::text,
  true
);
select set_config(
  'test.inv3',
  public.save_invoice(
    null, null,
    'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null,
    'c8000000-0000-0000-0000-000000000001', '2026-12-03', null, null,
    '[{"description": "Job 3", "quantity": 1, "unit_price": 200}]'::jsonb,
    null, array['c3000000-0000-0000-0000-000000000003']::uuid[]
  )::text,
  true
);
select public.void_invoice(current_setting('test.inv1')::uuid, '20000000-0000-0000-0000-000000000001', 'Cancelled');
select public.issue_invoice(current_setting('test.inv3')::uuid);

-- 5-7: initial get_cleaning_jobs payment statuses (void -> no_invoice, draft -> draft, sent -> awaiting_payment).
select is(
  (select payment_status from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000001'),
  'no_invoice',
  'a job whose only invoice was voided shows no_invoice'
);
select is(
  (select payment_status from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000002'),
  'draft',
  'a job with a draft invoice shows draft'
);
select is(
  (select payment_status from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000003'),
  'awaiting_payment',
  'a job with a sent invoice and 0 payments shows awaiting_payment'
);

-- 8-13: validation errors on record_invoice_payment and triggers.
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv2')::uuid, '20000000-0000-0000-0000-000000000001', 10, current_date)$$,
  '22023', null, 'cannot record payment against a draft invoice'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 0, current_date)$$,
  '22023', null, 'payment amount must be greater than 0'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 10, current_date + 5)$$,
  '22023', null, 'payment paid_on cannot be in the future'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 250, current_date)$$,
  '22023', null, 'payment amount cannot exceed remaining balance'
);
select throws_ok(
  $$insert into public.payments (invoice_id, amount) values (current_setting('test.inv2')::uuid, 10)$$,
  '23001', null, 'direct insert into payments is blocked for draft invoice'
);
select throws_ok(
  $$update public.invoices set paid_amount = 50 where id = current_setting('test.inv3')::uuid$$,
  '23001', null, 'direct edit of invoices.paid_amount is blocked'
);

-- 14-21: partial payment ($84.00 of $210.00 = 40% downpayment) with trimmed note.
select set_config(
  'test.p1',
  public.record_invoice_payment(
    current_setting('test.inv3')::uuid,
    '20000000-0000-0000-0000-000000000002',
    84.00,
    current_date - 2,
    ' Cash ',
    ' DEP-1 ',
    ' Initial deposit '
  )::text,
  true
);
select is(
  (select invoice_status_id from public.invoices where id = current_setting('test.inv3')::uuid),
  '20000000-0000-0000-0000-000000000002'::uuid,
  'partial payment leaves the invoice in Sent status'
);
select is(
  (select paid_amount from public.invoices where id = current_setting('test.inv3')::uuid),
  84.00::numeric,
  'trigger materializes invoices.paid_amount after partial payment'
);
select is(
  (select paid_on from public.invoices where id = current_setting('test.inv3')::uuid),
  null::date,
  'partial payment keeps invoices.paid_on null'
);
select is(
  (select (amount, payment_method, payment_reference, note)::text from public.get_invoice_payments(current_setting('test.inv3')::uuid)),
  '(84.00,Cash,DEP-1,"Initial deposit")',
  'get_invoice_payments returns the recorded partial payment with note'
);
select is(
  (select paid_amount from public.get_invoices('TC-') where id = current_setting('test.inv3')::uuid),
  84.00::numeric,
  'get_invoices returns accumulated paid_amount'
);
select is(
  (select paid_amount from public.get_invoices_for_cleaning_jobs(array['c3000000-0000-0000-0000-000000000003']::uuid[])),
  84.00::numeric,
  'get_invoices_for_cleaning_jobs returns accumulated paid_amount'
);
select is(
  (select (payment_status, payment_percent, payment_paid_amount)::text
     from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000003'),
  '(partial,40,84.00)',
  'get_cleaning_jobs reports partial payment status and rounded percentage'
);
select throws_ok(
  $$select public.void_invoice(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 'Oops')$$,
  '22023', null, 'cannot void a sent invoice while payments are recorded'
);

-- 22-26: sorting and filtering by payment_status.
select is(
  (select array_agg(payment_status order by row_num)
     from (
       select payment_status, row_number() over () as row_num
         from public.get_cleaning_jobs(
           p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[],
           p_sort_by => 'payment_status',
           p_sort_dir => 'asc'
         )
     ) s),
  array['no_invoice', 'draft', 'partial']::text[],
  'get_cleaning_jobs sorts ascending by payment_status'
);
select is(
  (select array_agg(payment_status order by row_num)
     from (
       select payment_status, row_number() over () as row_num
         from public.get_cleaning_jobs(
           p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[],
           p_sort_by => 'payment_status',
           p_sort_dir => 'desc'
         )
     ) s),
  array['partial', 'draft', 'no_invoice']::text[],
  'get_cleaning_jobs sorts descending by payment_status'
);
select is(
  (select array_agg(id::text order by id)
     from public.get_cleaning_jobs(
       p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[],
       p_payment_statuses => array['no_invoice', 'partial']::text[]
     )),
  array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000003'],
  'get_cleaning_jobs filters by p_payment_statuses including no_invoice and partial'
);
select is(
  (select count(*)
     from public.get_cleaning_jobs(
       p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[],
       p_payment_statuses => array['paid']::text[]
     )),
  0::bigint,
  'get_cleaning_jobs returns 0 rows when no job matches p_payment_statuses'
);
select throws_ok(
  $$select * from public.get_cleaning_jobs(p_payment_statuses => array['bogus']::text[])$$,
  '22023', null, 'get_cleaning_jobs rejects invalid payment status filter values'
);

-- 24-29: mark_invoice_paid settles the remaining $126.00 with note and transitions to Paid.
select lives_ok(
  $$select public.mark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', current_date, 'Bank transfer', 'BAL-2', ' Final balance ')$$,
  'mark_invoice_paid records the remaining balance'
);
select is(
  (select count(*) from public.get_invoice_payments(current_setting('test.inv3')::uuid)),
  2::bigint,
  'both partial and final payment rows are listed'
);
select is(
  (select paid_amount from public.invoices where id = current_setting('test.inv3')::uuid),
  210.00::numeric,
  'invoices.paid_amount equals invoice total once fully paid'
);
select is(
  (select (i.invoice_status_id, p.payment_method, p.payment_reference, p.note)::text
     from public.invoices i
     join public.payments p on p.invoice_id = i.id
    where i.id = current_setting('test.inv3')::uuid
    order by p.paid_on desc, p.created_at desc
    limit 1),
  '(20000000-0000-0000-0000-000000000003,"Bank transfer",BAL-2,"Final balance")',
  'invoice transitions to Paid and payment row stores method, reference, and note'
);
select is(
  (select (payment_status, payment_percent, payment_paid_amount)::text
     from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000003'),
  '(paid,100,210.00)',
  'get_cleaning_jobs reports paid (100%) when fully paid'
);
select throws_ok(
  $$insert into public.payments (invoice_id, amount) values (current_setting('test.inv3')::uuid, 1)$$,
  '23001', null, 'direct insert into payments is blocked once invoice is Paid'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000003', 10, current_date)$$,
  '22023', null, 'record_invoice_payment refuses when invoice is already Paid'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 10, current_date)$$,
  '40001', null, 'record_invoice_payment refuses stale Sent status when invoice is already Paid'
);
select throws_ok(
  $$select public.mark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000003', current_date)$$,
  '22023', null, 'mark_invoice_paid refuses when invoice is already Paid'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv1')::uuid, '20000000-0000-0000-0000-000000000004', 10, current_date)$$,
  '22023', null, 'record_invoice_payment refuses Void invoice'
);
select throws_ok(
  $$delete from public.payments where invoice_id = current_setting('test.inv3')::uuid$$,
  '23001', null, 'direct delete from payments is blocked while invoice is Paid'
);

-- 30-32: delete_invoice_payment on a Paid invoice moves it back to Sent and updates paid_amount.
select lives_ok(
  $$select public.delete_invoice_payment(
      (select id from public.get_invoice_payments(current_setting('test.inv3')::uuid) order by paid_on desc, created_at desc limit 1)
    )$$,
  'delete_invoice_payment removes the settling payment'
);
select is(
  (select (invoice_status_id, paid_on, paid_amount)::text from public.invoices where id = current_setting('test.inv3')::uuid),
  '(20000000-0000-0000-0000-000000000002,,84.00)',
  'deleting a payment on a Paid invoice returns it to Sent, clears paid_on, and updates paid_amount'
);
select is(
  (select sum(amount) from public.get_invoice_payments(current_setting('test.inv3')::uuid)),
  84.00::numeric,
  'the earlier partial payment remains intact'
);

-- 33-34: completing remaining balance via record_invoice_payment also transitions to Paid.
select lives_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 126.00, current_date, 'Card', 'CARD-9')$$,
  'record_invoice_payment completes the invoice when paying the exact remaining balance'
);
select is(
  (select invoice_status_id from public.invoices where id = current_setting('test.inv3')::uuid),
  '20000000-0000-0000-0000-000000000003'::uuid,
  'exact balance via record_invoice_payment marks the invoice Paid'
);
select lives_ok(
  $$select public.unmark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000003')$$,
  'reset inv3 to Sent to verify direct-insert auto-Paid trigger'
);
select lives_ok(
  $$insert into public.payments (invoice_id, amount, paid_on) values
      (current_setting('test.inv3')::uuid, 100.00, current_date - 1),
      (current_setting('test.inv3')::uuid, 110.00, current_date)$$,
  'direct inserts completing the total succeed'
);
select is(
  (select (invoice_status_id, paid_on = current_date, paid_amount)::text
     from public.invoices where id = current_setting('test.inv3')::uuid),
  '(20000000-0000-0000-0000-000000000003,t,210.00)',
  'trigger automatically marks invoice Paid when direct payments reach total'
);

-- 35-36: unmark_invoice_paid clears all payments, resets status to Sent, and resets paid_amount to 0.
select lives_ok(
  $$select public.unmark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000003')$$,
  'unmark_invoice_paid resets a Paid invoice with multiple payments'
);
select is(
  (select (paid_amount, (select count(*) from public.get_invoice_payments(current_setting('test.inv3')::uuid)))::text
     from public.invoices where id = current_setting('test.inv3')::uuid),
  '(0.00,0)',
  'unmark_invoice_paid removes all payment rows and resets paid_amount to 0'
);

-- 37-39: stale and tiny-payment percentage clamping (1% minimum when 0 < paid < total).
select throws_ok(
  $$select public.delete_invoice_payment('00000000-0000-0000-0000-000000000000')$$,
  '40001', null, 'delete_invoice_payment raises 40001 when payment does not exist'
);
select lives_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 0.10, current_date)$$,
  'small partial payment succeeds'
);
select is(
  (select payment_percent from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000003'),
  1,
  'payment_percent is clamped to at least 1% when paid_amount > 0'
);

-- 40-43: Alice (User role) can read payments via get_invoice_payments, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select is(
  (select count(*) from public.get_invoice_payments(current_setting('test.inv3')::uuid)),
  1::bigint,
  'a User can read payments via get_invoice_payments'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 10, current_date)$$,
  '42501', null, 'a User cannot record an invoice payment'
);
select throws_ok(
  $$select public.delete_invoice_payment((select id from public.payments where invoice_id = current_setting('test.inv3')::uuid limit 1))$$,
  '42501', null, 'a User cannot delete an invoice payment'
);
select throws_ok(
  $$insert into public.payments (invoice_id, amount) values (current_setting('test.inv3')::uuid, 10)$$,
  '42501', null, 'a User cannot insert directly into payments'
);

reset role;
select * from finish();
rollback;
```

- **Gate (Phase 2):** `pnpm test:db`
- **Expect:** All pgTAP files including `payments.test.sql` and `rbac.test.sql` pass (`Result: PASS`).

---

### Phase 3: Architecture documentation

8. **Create `docs/architecture/0026-Invoice-Payments.md`.**

```markdown
# 0026 Invoice payments (partial and full payments)

- Ticket: T3C-B116 (backend), T3C-F117 (invoices UI), T3C-F118 (cleaning jobs payment status column), T3C-F119 (cleaning jobs payment status filter)
- Plans: `.agents/plans/T3C-B116-Payments-Table.md`, `.agents/plans/T3C-F117-Invoice-Payments.md`, `.agents/plans/T3C-F118-Cleaning-Jobs-Payment-Status.md`, `.agents/plans/T3C-F119-Cleaning-Jobs-Filter-By-Payment-Status.md`
- Date: 2026-12-22
- Status: in progress (T3C-B116 implemented)
- Extends: [0022 Invoices](0022-Invoices.md)

## Decision

Payments are stored in `public.payments` (`id`, `invoice_id`, `amount`, `paid_on`, `payment_method`, `payment_reference`, `note`, `created_at`), supporting both partial payments and full settlement against an invoice. `payment_method` and `payment_reference` were moved off `public.invoices` onto `public.payments`, while `invoices.paid_amount` and `invoices.paid_on` remain synchronized on `public.invoices`.

- `invoices.paid_amount` is materialized on `public.invoices` by `payments_sync_invoice_paid_amount` and protected from direct edits (`invoices_protect_paid_amount` via `pg_trigger_depth()`), so list and detail queries read `paid_amount` in O(1) without scanning or summing `payments`.
- Covering/partial indexes (`invoice_cleaning_jobs_cleaning_job_id_idx` with `include (invoice_id)` and `invoices_active_payment_idx`) allow `get_cleaning_jobs` to resolve job payment statuses via Index-Only Scans on the current page only (and skip payment-status work on unpaged rows unless `p_sort_by = 'payment_status'`).
- A partial payment leaves the invoice in `Sent` status (`20000000-0000-0000-0000-000000000002`) with `invoices.paid_on = null`.
- Once cumulative `payments.amount` equals `invoices.total` (either via `record_invoice_payment` or `mark_invoice_paid`), the invoice transitions to `Paid` (`20000000-0000-0000-0000-000000000003`) and sets `invoices.paid_on`.
- `get_invoice_payments(p_invoice_id)` returns all payments for an invoice in chronological order (`paid_on asc, created_at asc, id asc`).
- `delete_invoice_payment(p_payment_id)` removes a single payment (returning a `Paid` invoice to `Sent` first); `unmark_invoice_paid` returns `Paid` to `Sent` and deletes all payments for that invoice; `void_invoice` refuses to void a `Sent` invoice that has recorded payments.
- `get_invoices` and `get_invoices_for_cleaning_jobs` return `paid_amount` alongside `total`.
- `get_cleaning_jobs` computes each job's `payment_status` (`no_invoice`, `draft`, `awaiting_payment`, `partial`, `paid`), `payment_percent`, and linked active invoice summary (`payment_invoice_id`, `payment_invoice_number`, `payment_invoice_total`, `payment_paid_amount`), ignoring `Void` invoices and supporting both sorting by `payment_status` and filtering by `p_payment_statuses`.
```

9. **Update `docs/architecture/0022-Invoices.md` and `AGENTS.md`.**
   - In `docs/architecture/0022-Invoices.md`, find (anchor line `Payment is columns on the invoice (`paid_on`, `payment_method`, `payment_reference`), not a table:`):
```markdown
Payment is columns on the invoice (`paid_on`, `payment_method`, `payment_reference`), not a table: there are no partial payments. The check constraint `invoices_paid_matches_status` ties the Paid status to `paid_on`.
```
     Replace with:
```markdown
Payment records live in `public.payments` ([0026](0026-Invoice-Payments.md)), holding each payment's `amount`, `paid_on`, `payment_method`, `payment_reference`, and `note`, while `paid_amount` and `paid_on` on `invoices` stay synchronized (`invoices_paid_matches_status`).
```
   - In `AGENTS.md`, find (anchor line `- Invoices: [0018 Invoice templates]`):
```markdown
- Invoices: [0018 Invoice templates](docs/architecture/0018-Invoice-Templates.md), [0020 Company billing details](docs/architecture/0020-Company-Billing-Details.md), [0022 Invoices](docs/architecture/0022-Invoices.md).
```
     Replace with:
```markdown
- Invoices: [0018 Invoice templates](docs/architecture/0018-Invoice-Templates.md), [0020 Company billing details](docs/architecture/0020-Company-Billing-Details.md), [0022 Invoices](docs/architecture/0022-Invoices.md), [0026 Invoice payments](docs/architecture/0026-Invoice-Payments.md).
```

- **Gate (Full for B116):** `pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm test:db`
- **Expect:** Zero lint/format/type errors, all Vitest suites pass without `.env.local`, and all pgTAP tests pass.

---

## Rollback

- Create a new migration dropping `public.get_invoice_payments(uuid)`, `public.record_invoice_payment(uuid, uuid, numeric, date, text, text, text)`, `public.delete_invoice_payment(uuid)`, re-adding `payment_method` and `payment_reference` (and their constraints) to `public.invoices` and backfilling from the latest payment per `Paid` invoice, restoring `mark_invoice_paid` (`0078` 5-arg signature), `unmark_invoice_paid`, `void_invoice`, `invoices_block_sent_edits` (`0078`), `invoice_cleaning_jobs_cleaning_job_id_idx` (`0079`), `get_invoices` (`0081`), `get_invoices_for_cleaning_jobs` (`0080`), and `get_cleaning_jobs` (`0093`), dropping `public.payments` (plus its `'payments'` rows in `app_permissions`), and dropping `invoices_active_payment_idx`, `invoices_protect_paid_amount`, and `invoices.paid_amount`; then run `pnpm db:reset`.
- Revert `supabase/seeds/23_invoices.sql`, `supabase/tests/database/invoices_seed.test.sql`, `supabase/tests/database/invoices.test.sql`, `src/types/db.ts`, `src/features/invoices/api/fetchInvoices.ts`, `src/features/invoices/pages/InvoiceShow.tsx`, `src/features/invoices/pages/InvoiceShow.test.tsx`, `src/features/invoices/pages/InvoiceEdit.test.tsx`, `src/features/invoices/utils/invoiceToFormValues.test.ts`, `supabase/functions/render-invoice/index.test.ts`, `docs/architecture/0022-Invoices.md`, and `AGENTS.md`, and remove `supabase/tests/database/payments.test.sql` and `docs/architecture/0026-Invoice-Payments.md`.

## Conventional commits

Branch: `feat/T3C-B116-F117-F118-F119-Invoice-Payments` from `main`.

1. `feat(db): add payments table, paid_amount sync and covering indexes` (`supabase/migrations/0096_payments.sql`) — `Refs: T3C-B116`
2. `feat(db): add payment RPCs and list payment status columns` (`supabase/migrations/0097_payment_rpcs_and_list_columns.sql`, `supabase/seeds/23_invoices.sql`, `src/types/database.types.ts`, `src/types/db.ts`, `src/features/invoices/api/fetchInvoices.ts`, `src/features/invoices/pages/InvoiceShow.tsx`, `src/features/invoices/pages/InvoiceShow.test.tsx`, `src/features/invoices/pages/InvoiceEdit.test.tsx`, `src/features/invoices/utils/invoiceToFormValues.test.ts`, `supabase/functions/render-invoice/index.test.ts`) — `Refs: T3C-B116`
3. `test(db): cover payments table, RPCs and job payment status` (`supabase/tests/database/invoices_seed.test.sql`, `supabase/tests/database/invoices.test.sql`, `supabase/tests/database/payments.test.sql`) — `Refs: T3C-B116`
4. `docs(agents): document invoice payments architecture` (`docs/architecture/0026-Invoice-Payments.md`, `docs/architecture/0022-Invoices.md`, `AGENTS.md`) — `Refs: T3C-B116`

PR title: `feat(db): add payments table and payment RPCs`
