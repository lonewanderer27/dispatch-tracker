# T3C-B120-F121 Status history tables (`cleaning_job_updates`, `invoices_updates`), `Partially Paid` invoice status, and lifecycle stepper

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Note any pre-existing uncommitted/untracked files in `git status --short` (`deno.lock`, `.agents/plans/T3C-B32-Logs-Table.md`, `.agents/plans/T3C-B56-Logs-Seed.md`, `.agents/plans/T3C-F110-Audit-Logs.md`, `.agents/plans/T3C-NNN-Clients-And-Company-Cleaners-Created-At.md`, `.agents/plans/T3C-NNN-View-Client.md`, `cleaners.csv`, `payment-user-stories.csv`) and never stage or overwrite them. Every new file below is given in full and every edit as an exact find and replace: copy them byte for byte.

## Why

- **T3C-B120** ("As developer, I want to record for when, what and who changed the status of the cleaning job"):
  - Reuse the existing unused `public.cleaning_job_updates` table (`0023_cleaning_job_updates.sql`) by dropping `description` and adding `old_status_id`, `new_status_id`, and `changed_by` (alongside `created_at`) maintained by triggers on `public.cleaning_jobs`.
  - Create `public.invoices_updates` (`invoice_id`, `old_status_id`, `new_status_id`, `changed_by`, `created_at`) maintained by triggers on `public.invoices` so every invoice status change (including `Sent` / `Awaiting Payment`, `Partially Paid`, and `Paid`) records when, what, and who.
- **Partially Paid status (`invoice_statuses`):**
  - Add `'Partially Paid'` (`20000000-0000-0000-0000-000000000005`) to `public.invoice_statuses`.
  - Automatically transition a `Sent` invoice to `Partially Paid` when a partial payment is recorded (`0 < paid_amount < total`), move it back to `Sent` if all partial payments are removed (`paid_amount = 0`), and transition it to `Paid` once settled in full (`paid_amount >= total`).
- **T3C-F121** ("As operations, I want to see a stepper component that visualizes the status and the date it changed to that status, reusable at the top of View Cleaning Job and View Invoice"):
  - Build a shared `StatusStepper` component (`src/shared/status-stepper/`) reading from `cleaning_job_updates` and `invoices_updates` that visualizes `Booked`, `Confirmed`, `In Progress`, `Done`, `Awaiting Payment`, `Partially Paid` (when active or previously entered), and `Fully Paid`, and place it at the top of `CleaningJobShow` and `InvoiceShow`.

## Facts (verified 2026-12-26)

1. Branch `main` is at `9b3e67b`. The latest migration in `supabase/migrations/` is `0098_invoice_status_reference_rows.sql`. Next free migration numbers are **`0099`** and **`0100`**.
2. Latest architecture doc in `docs/architecture/` is `0026-Invoice-Payments.md`. Next free number is **`0027`**.
3. `supabase/migrations/0023_cleaning_job_updates.sql` creates `public.cleaning_job_updates (id, cleaning_job_id, description, created_at)`, with policies `cleaning_job_updates_select`, `_insert`, `_update`, `_delete` and 3 `app_permissions` rows. It has zero references in `src/` and is tested by `supabase/tests/database/cleaning_job_updates.test.sql`.
4. `supabase/seeds/04_cleaning_statuses.sql:5-10` defines the 4 cleaning statuses:
   - Booked: `'10000000-0000-0000-0000-000000000001'`
   - Confirmed: `'10000000-0000-0000-0000-000000000002'`
   - In Progress: `'10000000-0000-0000-0000-000000000003'`
   - Done: `'10000000-0000-0000-0000-000000000004'`
5. `supabase/migrations/0098_invoice_status_reference_rows.sql:3-8` and `supabase/seeds/20_invoice_statuses.sql:5-10` define the 4 existing invoice statuses:
   - Draft: `'20000000-0000-0000-0000-000000000001'`
   - Sent: `'20000000-0000-0000-0000-000000000002'`
   - Paid: `'20000000-0000-0000-0000-000000000003'`
   - Void: `'20000000-0000-0000-0000-000000000004'`
6. `supabase/tests/database/rbac.test.sql:61-69` fails if any `public` table lacks a row in `public.app_permissions` for all three roles (`30000000-0000-0000-0000-000000000001` Admin, `...0002` User, `...0003` Super Admin). `supabase/tests/database/rls.test.sql:23-29` fails if any `public` table has RLS disabled.
7. `supabase/migrations/0078_invoices_billing.sql:120-146` defines `invoices_check_status_move()`. `0096_payments.sql:11-26,63-160` defines `invoices_block_sent_edits()`, `payments_check_invoice_and_total()`, and `payments_sync_invoice_paid_amount()`. `0097_payment_rpcs_and_list_columns.sql` defines `record_invoice_payment`, `mark_invoice_paid`, `unmark_invoice_paid`, `delete_invoice_payment`, `get_invoices`, and `get_cleaning_jobs`.
8. `supabase/tests/database/invoice_statuses.test.sql:9-26` checks exact `invoice_statuses` rows `'2000...0001'..'2000...0004'`. `supabase/tests/database/payments.test.sql:147,235,296,310` assumes a partially paid invoice stays `'2000...0002'` (`Sent`). `supabase/tests/database/invoices_seed.test.sql:15` asserts `4` seeded invoices covering `4` distinct statuses.
9. `supabase/config.jsonc:88-115` lists `seed.sql_paths` ending with `"./seeds/26_recurring_cleaning_jobs.sql"`.
10. `src/shared/invoice-check/invoiceStatus.ts:1-34` defines `DRAFT_STATUS_ID`, `SENT_STATUS_ID`, `PAID_STATUS_ID`, `VOID_STATUS_ID`, and `INVOICE_STATUSES`, re-exported by `src/features/invoices/utils/invoiceStatus.ts` and tested by `src/features/invoices/utils/invoiceStatus.test.ts`.
11. `src/features/invoices/components/InvoiceActions.tsx`, `MarkPaidModal.tsx`, `InvoicePaymentsSection.tsx`, `src/features/invoices/pages/InvoiceList.tsx`, and `src/shared/invoice-check/ExistingInvoicesNotice.tsx` handle `Sent` / `Paid` invoice payment actions and progress display.
12. `src/features/cleaning-jobs/pages/CleaningJobShow.tsx:82-180` loads `job` and `linkedInvoices`; `CleaningJobShow.test.tsx:161` asserts `expect(screen.getByText('Booked')).toBeInTheDocument()`.
13. `src/features/invoices/pages/InvoiceShow.tsx:31-93` loads `invoice` (`useInvoice(id)`); `e2e/invoices.spec.ts:142` runs `await expect(page.getByText('Fully Paid')).toBeVisible()`.

## Decisions already made (do not reopen)

- **Reuse `public.cleaning_job_updates` (`0099_cleaning_job_updates_status_tracking.sql`):**
  - Clear any rows (none in seeds/prod), drop `description`, and add `old_status_id uuid null references public.cleaning_statuses (id)`, `new_status_id uuid not null references public.cleaning_statuses (id)`, and `changed_by uuid null references public.profiles (id) on delete set null`, with `cleaning_job_updates_status_changed check (old_status_id is distinct from new_status_id)`.
  - Append-only via triggers: keep `cleaning_job_updates_select` (`has_permission('cleaning_job_updates', 'read')`), revoke `insert, update, delete` from `authenticated`, drop the write policies, and set `create/update/delete = false` in `app_permissions` for `'cleaning_job_updates'` so history cannot be forged directly.
  - Triggers `cleaning_jobs_record_initial_status` (`AFTER INSERT`) and `cleaning_jobs_record_status_change` (`AFTER UPDATE OF cleaning_status_id WHEN (old.cleaning_status_id is distinct from new.cleaning_status_id)`) call `public.record_cleaning_job_status_change()` (`security definer set search_path = ''`), resolving `auth.uid()` against `public.profiles` (nullable if triggered outside a user JWT) and recording `new.created_at` on `INSERT` or `now()` on `UPDATE`.
  - Backfill existing `public.cleaning_jobs` rows with `(j.id, null, j.cleaning_status_id, null, j.created_at)`.
- **New `'Partially Paid'` status and `public.invoices_updates` (`0100_invoices_updates_and_partially_paid.sql`):**
  - Insert `'20000000-0000-0000-0000-000000000005'`, `'Partially Paid'` into `public.invoice_statuses` (and `supabase/seeds/20_invoice_statuses.sql`).
  - Create `public.invoices_updates (id, invoice_id, old_status_id, new_status_id, changed_by, created_at)` with `invoices_updates_status_changed check (old_status_id is distinct from new_status_id)`, RLS enabled, `SELECT`-only for `authenticated` via `has_permission('invoices_updates', 'read')`, and `app_permissions` rows for all 3 roles.
  - Triggers `invoices_record_initial_status` (`AFTER INSERT`) and `invoices_record_status_change` (`AFTER UPDATE OF invoice_status_id WHEN (old.invoice_status_id is distinct from new.invoice_status_id)`) call `public.record_invoice_status_change()` (`security definer`).
  - **`Partially Paid` lifecycle rules:**
    - `invoices_block_sent_edits()` protects `Sent`, `Partially Paid`, `Paid`, and `Void` rows identically.
    - `invoices_check_status_move()` allows `Draft -> Sent`, `Draft -> Void`, `Sent -> Partially Paid`, `Sent -> Paid`, `Sent -> Void`, `Partially Paid -> Paid`, `Partially Paid -> Sent`, `Paid -> Partially Paid`, and `Paid -> Sent`.
    - `payments_check_invoice_and_total()` allows payment writes when parent invoice is `Sent` (`0002`) or `Partially Paid` (`0005`).
    - `payments_sync_invoice_paid_amount()` sets:
      - `Paid` (`0003`) + `paid_on = v_latest_paid_on` when `v_total > 0 and v_new_paid >= v_total`;
      - `Partially Paid` (`0005`) + `paid_on = null` when `v_new_paid > 0 and (v_total = 0 or v_new_paid < v_total)` (skipped when transaction-local `app.invoice_unmarking_paid` matches `v_invoice_id::text` during `unmark_invoice_paid`, so clearing all payments records a single clean `Paid -> Sent` transition);
      - `Sent` (`0002`) + `paid_on = null` when `v_new_paid = 0 and v_status = Partially Paid` (all partial payments removed).
    - `record_invoice_payment` and `mark_invoice_paid` accept both `Sent` and `Partially Paid` as `p_expected_status_id`.
    - `delete_invoice_payment` accepts `Sent`, `Partially Paid`, and `Paid`; when removing a payment from a `Paid` invoice, moves it directly to `Partially Paid` (if other payments remain) or `Sent` (if none remain) before deleting the row, avoiding a noisy intermediate transition in `invoices_updates`.
    - `get_invoices` orders statuses `Draft, Sent, Partially Paid, Paid, Void`; `get_cleaning_jobs` ranks `Paid > Partially Paid > Sent > Draft` and recognizes `Partially Paid` (`0005`) as `'partial'`.
    - Backfill any pre-existing `Sent` invoice with `0 < paid_amount < total` to `Partially Paid`, then backfill `invoices_updates` for pre-existing invoices.
- **Seeds (`20_invoice_statuses.sql`, `27_cleaning_job_updates.sql`, `28_invoices_updates.sql`):**
  - Keep `23_invoices.sql`'s 4 invoices untouched (`invoices_seed.test.sql` asserts 4 invoices / 4 statuses). Add `27_cleaning_job_updates.sql` and `28_invoices_updates.sql` (idempotent, timestamps computed relative to `cleaning_jobs.created_at`/`schedule` and `invoices.invoice_date`/`paid_on` so `refresh-seed-dates` keeps them valid).
- **Reusable `StatusStepper` (`src/shared/status-stepper/`):**
  - Visualizes `1. Booked`, `2. Confirmed`, `3. In Progress`, `4. Done`, `5. Awaiting Payment`, optional `6. Partially Paid` (inserted right after `Awaiting Payment` whenever the invoice is currently `Partially Paid` OR `invoices_updates` records that the invoice passed through `Partially Paid` before `Paid`), and `6/7. Fully Paid`, each with its transition date (`cleaning_job_updates.created_at` for cleaning steps, `invoices_updates.created_at` for invoice steps, falling back to `paid_on` when needed).
  - Placed at the top of `CleaningJobShow` and `InvoiceShow`.

### Open questions (do not block)

- None.

## Out of scope

- Displaying `changed_by` actor names in the stepper UI or adding a separate audit drawer (T3C-B120 stores `changed_by` in `cleaning_job_updates` and `invoices_updates`; T3C-F121 renders statuses and dates).
- Adding a dedicated 5th seeded invoice in `Partially Paid` state to `23_invoices.sql` (`invoices_seed.test.sql` asserts 4 invoices; `Partially Paid` transitions are thoroughly covered by `payments.test.sql`, `invoices_updates.test.sql`, Vitest, and Playwright E2E).

---

## Steps

Working directory for every command: the repo root (`dispatch-tracker`).

### Phase 1: Database migrations, seeds, pgTAP tests, and type generation

#### Step 0. Branch and baseline check

```bash
git status --short && git switch -c feat/T3C-B120-F121-Status-History-Stepper main && pnpm db:start && ls supabase/migrations/ | tail -n 3 && ls docs/architecture/ | tail -n 3
```

**Gate:** `git branch --show-current`
**Expect:** `feat/T3C-B120-F121-Status-History-Stepper`, `0098_invoice_status_reference_rows.sql` is last in `supabase/migrations/`, and `0026-Invoice-Payments.md` is last in `docs/architecture/`. If `git status --short` shows unexpected changes outside the pre-existing files listed at the top, or any file is missing, **stop and report**.

#### Step 1. Create `supabase/migrations/0099_cleaning_job_updates_status_tracking.sql`

Create `supabase/migrations/0099_cleaning_job_updates_status_tracking.sql` with exactly this content:

```sql
-- 0099_cleaning_job_updates_status_tracking: reuse public.cleaning_job_updates to record when,
-- what, and who changed each cleaning job's status via triggers on public.cleaning_jobs (T3C-B120).

delete from public.cleaning_job_updates;

alter table public.cleaning_job_updates
  drop column description,
  add column old_status_id uuid null references public.cleaning_statuses (id),
  add column new_status_id uuid not null references public.cleaning_statuses (id),
  add column changed_by    uuid null references public.profiles (id) on delete set null,
  add constraint cleaning_job_updates_status_changed
    check (old_status_id is distinct from new_status_id);

create index cleaning_job_updates_job_created_at_idx
  on public.cleaning_job_updates (cleaning_job_id, created_at asc, id asc);

create index cleaning_job_updates_changed_by_idx
  on public.cleaning_job_updates (changed_by);


-- Append-only via triggers: authenticated roles can read; direct client writes are denied.
revoke insert, update, delete on public.cleaning_job_updates from authenticated;

drop policy if exists cleaning_job_updates_insert on public.cleaning_job_updates;
drop policy if exists cleaning_job_updates_update on public.cleaning_job_updates;
drop policy if exists cleaning_job_updates_delete on public.cleaning_job_updates;

update public.app_permissions
   set "read" = true, "create" = false, "update" = false, "delete" = false
 where resource = 'cleaning_job_updates';


-- Trigger function capturing initial status on INSERT and transitions on UPDATE OF cleaning_status_id.
create function public.record_cleaning_job_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  select p.id
    into v_actor
    from public.profiles p
   where p.id = (select auth.uid());

  if tg_op = 'INSERT' then
    insert into public.cleaning_job_updates (
      cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
    ) values (
      new.id, null, new.cleaning_status_id, v_actor, coalesce(new.created_at, now())
    );
    return new;
  end if;

  if tg_op = 'UPDATE' and new.cleaning_status_id is distinct from old.cleaning_status_id then
    insert into public.cleaning_job_updates (
      cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
    ) values (
      new.id, old.cleaning_status_id, new.cleaning_status_id, v_actor, now()
    );
  end if;

  return new;
end;
$$;

create trigger cleaning_jobs_record_initial_status
  after insert on public.cleaning_jobs
  for each row execute function public.record_cleaning_job_status_change();

create trigger cleaning_jobs_record_status_change
  after update of cleaning_status_id on public.cleaning_jobs
  for each row
  when (old.cleaning_status_id is distinct from new.cleaning_status_id)
  execute function public.record_cleaning_job_status_change();


-- Backfill one initial history entry for any pre-existing cleaning_jobs rows on hosted projects.
insert into public.cleaning_job_updates (
  cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
)
select j.id, null, j.cleaning_status_id, null, j.created_at
  from public.cleaning_jobs j
 where not exists (
   select 1 from public.cleaning_job_updates u
    where u.cleaning_job_id = j.id
 );
```

#### Step 2. Create `supabase/migrations/0100_invoices_updates_and_partially_paid.sql`

Create `supabase/migrations/0100_invoices_updates_and_partially_paid.sql` with exactly this content:

```sql
-- 0100_invoices_updates_and_partially_paid:
-- 1) Add 'Partially Paid' ('20000000-0000-0000-0000-000000000005') to public.invoice_statuses.
-- 2) Create public.invoices_updates (old_status_id, new_status_id, changed_by, created_at) with
--    triggers on public.invoices.
-- 3) Update invoice/payment triggers & RPCs so partial payments move Sent -> Partially Paid,
--    removing all partial payments returns Partially Paid -> Sent, and settling moves -> Paid.

-- 1. Partially Paid invoice status.
insert into public.invoice_statuses (id, name) values
  ('20000000-0000-0000-0000-000000000005', 'Partially Paid')
on conflict (id) do update
set name = excluded.name;


-- 2. invoices_updates table (append-only status history via triggers).
create table public.invoices_updates (
  id            uuid primary key default gen_random_uuid(),
  invoice_id    uuid not null references public.invoices (id) on delete cascade,
  old_status_id uuid null references public.invoice_statuses (id),
  new_status_id uuid not null references public.invoice_statuses (id),
  changed_by    uuid null references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint invoices_updates_status_changed
    check (old_status_id is distinct from new_status_id)
);

create index invoices_updates_invoice_created_at_idx
  on public.invoices_updates (invoice_id, created_at asc, id asc);

create index invoices_updates_changed_by_idx
  on public.invoices_updates (changed_by);

alter table public.invoices_updates enable row level security;

revoke all on public.invoices_updates from anon, authenticated;
grant select on public.invoices_updates to authenticated;

create policy invoices_updates_select
  on public.invoices_updates for select to authenticated
  using ((select public.has_permission('invoices_updates', 'read')));

insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoices_updates', true, false, false, false),
  ('30000000-0000-0000-0000-000000000002', 'invoices_updates', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoices_updates', true, false, false, false);


-- 3. Trigger function capturing initial Draft and subsequent invoice status changes.
create function public.record_invoice_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  select p.id
    into v_actor
    from public.profiles p
   where p.id = (select auth.uid());

  if tg_op = 'INSERT' then
    insert into public.invoices_updates (
      invoice_id, old_status_id, new_status_id, changed_by, created_at
    ) values (
      new.id, null, new.invoice_status_id, v_actor, now()
    );
    return new;
  end if;

  if tg_op = 'UPDATE' and new.invoice_status_id is distinct from old.invoice_status_id then
    insert into public.invoices_updates (
      invoice_id, old_status_id, new_status_id, changed_by, created_at
    ) values (
      new.id, old.invoice_status_id, new.invoice_status_id, v_actor, now()
    );
  end if;

  return new;
end;
$$;


-- 4. Update invoice & payment triggers to support Partially Paid.
create or replace function public.invoices_block_sent_edits()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.invoice_status_id in (
    '20000000-0000-0000-0000-000000000002',  -- Sent
    '20000000-0000-0000-0000-000000000005',  -- Partially Paid
    '20000000-0000-0000-0000-000000000003',  -- Paid
    '20000000-0000-0000-0000-000000000004'   -- Void
  )
     and (to_jsonb(new) - array['invoice_status_id', 'paid_on', 'paid_amount', 'void_reason', 'updated_at'])
         is distinct from
         (to_jsonb(old) - array['invoice_status_id', 'paid_on', 'paid_amount', 'void_reason', 'updated_at']) then
    raise exception 'invoice % is sent, paid or void: only its status and payment details can be changed', old.id
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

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
       ('20000000-0000-0000-0000-000000000001'::uuid, '20000000-0000-0000-0000-000000000002'::uuid),  -- Draft -> Sent
       ('20000000-0000-0000-0000-000000000001'::uuid, '20000000-0000-0000-0000-000000000004'::uuid),  -- Draft -> Void
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000005'::uuid),  -- Sent -> Partially Paid
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000003'::uuid),  -- Sent -> Paid
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000004'::uuid),  -- Sent -> Void
       ('20000000-0000-0000-0000-000000000005'::uuid, '20000000-0000-0000-0000-000000000003'::uuid),  -- Partially Paid -> Paid
       ('20000000-0000-0000-0000-000000000005'::uuid, '20000000-0000-0000-0000-000000000002'::uuid),  -- Partially Paid -> Sent
       ('20000000-0000-0000-0000-000000000003'::uuid, '20000000-0000-0000-0000-000000000005'::uuid),  -- Paid -> Partially Paid
       ('20000000-0000-0000-0000-000000000003'::uuid, '20000000-0000-0000-0000-000000000002'::uuid)   -- Paid -> Sent
     ) then
    raise exception 'invoice % cannot move from status % to status %', old.id, old.invoice_status_id, new.invoice_status_id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function public.payments_check_invoice_and_total()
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

  if v_status is null
     or v_status not in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005') then
    raise exception 'invoice % must be Sent or Partially Paid to change its payments', v_invoice_id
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

create or replace function public.payments_sync_invoice_paid_amount()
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
  v_unmarking      boolean := current_setting('app.invoice_unmarking_paid', true) = v_invoice_id::text;
begin
  select coalesce(sum(p.amount), 0), max(p.paid_on)
    into v_new_paid, v_latest_paid_on
    from public.payments p
   where p.invoice_id = v_invoice_id;

  select total, invoice_status_id
    into v_total, v_status
    from public.invoices
   where id = v_invoice_id;

  if v_status in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005')
     and not v_unmarking then
    if v_total > 0 and v_new_paid >= v_total then
      update public.invoices
         set paid_amount = v_new_paid,
             invoice_status_id = '20000000-0000-0000-0000-000000000003',
             paid_on = v_latest_paid_on
       where id = v_invoice_id;
    elsif v_new_paid > 0 then
      update public.invoices
         set paid_amount = v_new_paid,
             invoice_status_id = '20000000-0000-0000-0000-000000000005',
             paid_on = null
       where id = v_invoice_id;
    elsif v_status = '20000000-0000-0000-0000-000000000005' then
      update public.invoices
         set paid_amount = 0,
             invoice_status_id = '20000000-0000-0000-0000-000000000002',
             paid_on = null
       where id = v_invoice_id;
    else
      update public.invoices
         set paid_amount = v_new_paid
       where id = v_invoice_id;
    end if;
  else
    update public.invoices
       set paid_amount = v_new_paid
     where id = v_invoice_id;
  end if;

  return null;
end;
$$;


-- 5. Backfill pre-existing Sent invoices that already have partial payments, install the
-- invoices_updates triggers, and backfill initial history rows for existing invoices.
update public.invoices
   set invoice_status_id = '20000000-0000-0000-0000-000000000005'
 where invoice_status_id = '20000000-0000-0000-0000-000000000002'
   and paid_amount > 0
   and paid_amount < total;

create trigger invoices_record_initial_status
  after insert on public.invoices
  for each row execute function public.record_invoice_status_change();

create trigger invoices_record_status_change
  after update of invoice_status_id on public.invoices
  for each row
  when (old.invoice_status_id is distinct from new.invoice_status_id)
  execute function public.record_invoice_status_change();

insert into public.invoices_updates (
  invoice_id, old_status_id, new_status_id, changed_by, created_at
)
select i.id,
       null,
       i.invoice_status_id,
       null,
       coalesce(
         i.paid_on::timestamp at time zone 'America/Edmonton',
         i.updated_at,
         i.invoice_date::timestamp at time zone 'America/Edmonton'
       )
  from public.invoices i
 where not exists (
   select 1 from public.invoices_updates u
    where u.invoice_id = i.id
 );


-- 6. Update payment & list RPCs to accept and display Partially Paid.
create or replace function public.record_invoice_payment(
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

  if p_expected_status_id is null
     or p_expected_status_id not in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005') then
    raise exception 'Only a sent or partially paid invoice can receive payments' using errcode = '22023';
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

  -- Inserting into payments triggers payments_sync_invoice_paid_amount, transitioning Sent ->
  -- Partially Paid when partial or -> Paid when cumulative payments reach total.
  insert into public.payments (
    invoice_id, amount, paid_on, payment_method, payment_reference, note
  ) values (
    p_invoice_id, v_amount, p_paid_on, v_method, v_reference, v_note
  )
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

create or replace function public.mark_invoice_paid(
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
  if p_expected_status_id is null
     or p_expected_status_id not in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005') then
    raise exception 'Only a sent or partially paid invoice can be marked paid' using errcode = '22023';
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

  perform set_config('app.invoice_unmarking_paid', p_invoice_id::text, true);

  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000002',
         paid_on = null
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id;

  if not found then
    perform set_config('app.invoice_unmarking_paid', '', true);
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  delete from public.payments where invoice_id = p_invoice_id;
  perform set_config('app.invoice_unmarking_paid', '', true);
end;
$$;

create or replace function public.delete_invoice_payment(p_payment_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_invoice_id     uuid;
  v_status_id      uuid;
  v_remaining_paid numeric(12, 2);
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

  if v_status_id not in (
    '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000005',
    '20000000-0000-0000-0000-000000000003'
  ) then
    raise exception 'Payments on this invoice status cannot be removed' using errcode = '22023';
  end if;

  if v_status_id = '20000000-0000-0000-0000-000000000003' then
    select coalesce(sum(amount), 0)
      into v_remaining_paid
      from public.payments
     where invoice_id = v_invoice_id
       and id <> p_payment_id;

    update public.invoices
       set invoice_status_id = case
             when v_remaining_paid > 0 then '20000000-0000-0000-0000-000000000005'::uuid
             else '20000000-0000-0000-0000-000000000002'::uuid
           end,
           paid_on = null
     where id = v_invoice_id;
  end if;

  delete from public.payments where id = p_payment_id;
end;
$$;

-- Include Partially Paid in lifecycle status sorting on get_invoices.
create or replace function public.get_invoices(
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
    '20000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000005',
    '20000000-0000-0000-0000-000000000003',
    '20000000-0000-0000-0000-000000000004']::uuid[];
begin
  if p_sort_by is null or p_sort_by not in ('date', 'number', 'client', 'issuer', 'total', 'status') then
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

-- Recognize Partially Paid (2000...0005) in get_cleaning_jobs payment status lookups and sorting.
create or replace function public.get_cleaning_jobs(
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
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000005'
               or inv.paid_amount > 0 then 'partial'
          else 'awaiting_payment'
        end as status,
        case
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 100
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000003'
               or (inv.total > 0 and inv.paid_amount >= inv.total) then 400
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000005'
               or (inv.paid_amount > 0 and inv.total > 0)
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
          when '20000000-0000-0000-0000-000000000005' then 2
          when '20000000-0000-0000-0000-000000000002' then 3
          else 4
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
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000005'
           or pi.paid_amount > 0 then 'partial'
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
        when '20000000-0000-0000-0000-000000000005' then 2
        when '20000000-0000-0000-0000-000000000002' then 3
        else 4
      end,
      inv.invoice_date desc,
      inv.updated_at desc
    limit 1
  ) pi on true
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;
```

#### Step 3. Update `supabase/seeds/20_invoice_statuses.sql`, create `27_cleaning_job_updates.sql` and `28_invoices_updates.sql`, and register them in `supabase/config.jsonc`

1. Edit `supabase/seeds/20_invoice_statuses.sql`:
   - Find (anchor line `  ('20000000-0000-0000-0000-000000000004', 'Void')`):

```sql
  ('20000000-0000-0000-0000-000000000003', 'Paid'),
  ('20000000-0000-0000-0000-000000000004', 'Void')
on conflict (id) do nothing;
```

   - Replace with:

```sql
  ('20000000-0000-0000-0000-000000000003', 'Paid'),
  ('20000000-0000-0000-0000-000000000004', 'Void'),
  ('20000000-0000-0000-0000-000000000005', 'Partially Paid')
on conflict (id) do nothing;
```

2. Create `supabase/seeds/27_cleaning_job_updates.sql` with exactly this content:

```sql
-- Local development seed: realistic multi-step cleaning job status history in cleaning_job_updates.
-- NEVER run against a hosted project.
-- Needs 01_users.sql, 04_cleaning_statuses.sql and 13_cleaning_jobs.sql.
-- Safe to run more than once.

do $$
declare
  c_booked      constant uuid := '10000000-0000-0000-0000-000000000001';
  c_confirmed   constant uuid := '10000000-0000-0000-0000-000000000002';
  c_in_progress constant uuid := '10000000-0000-0000-0000-000000000003';
  c_done        constant uuid := '10000000-0000-0000-0000-000000000004';
  c_admin       constant uuid := '11111111-1111-1111-1111-111111111111';
  v_job         record;
  v_confirmed   timestamptz;
begin
  for v_job in
    select j.id, j.cleaning_status_id, j.created_at, j.schedule, j.est_hours
      from public.cleaning_jobs j
     where j.id::text like 'e3000000-%'
       and (select count(*) from public.cleaning_job_updates u where u.cleaning_job_id = j.id) = 1
       and exists (
         select 1 from public.cleaning_job_updates u
          where u.cleaning_job_id = j.id
            and u.old_status_id is null
            and u.new_status_id = j.cleaning_status_id
            and u.changed_by is null
       )
  loop
    if v_job.cleaning_status_id = c_booked then
      update public.cleaning_job_updates
         set changed_by = c_admin
       where cleaning_job_id = v_job.id
         and changed_by is null;
      continue;
    end if;

    delete from public.cleaning_job_updates where cleaning_job_id = v_job.id;

    v_confirmed := least(v_job.created_at + interval '1 day', v_job.schedule - interval '1 hour');

    insert into public.cleaning_job_updates (
      cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
    ) values (
      v_job.id, null, c_booked, c_admin, v_job.created_at
    );

    if v_job.cleaning_status_id in (c_confirmed, c_in_progress, c_done) then
      insert into public.cleaning_job_updates (
        cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
      ) values (
        v_job.id, c_booked, c_confirmed, c_admin, v_confirmed
      );
    end if;

    if v_job.cleaning_status_id in (c_in_progress, c_done) then
      insert into public.cleaning_job_updates (
        cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
      ) values (
        v_job.id, c_confirmed, c_in_progress, c_admin, v_job.schedule
      );
    end if;

    if v_job.cleaning_status_id = c_done then
      insert into public.cleaning_job_updates (
        cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
      ) values (
        v_job.id, c_in_progress, c_done, c_admin, v_job.schedule + make_interval(hours => v_job.est_hours)
      );
    end if;
  end loop;
end;
$$;
```

3. Create `supabase/seeds/28_invoices_updates.sql` with exactly this content:

```sql
-- Local development seed: realistic invoice status history timestamps in invoices_updates.
-- NEVER run against a hosted project.
-- Needs 01_users.sql, 20_invoice_statuses.sql and 23_invoices.sql.
-- Safe to run more than once.

do $$
declare
  c_draft constant uuid := '20000000-0000-0000-0000-000000000001';
  c_sent  constant uuid := '20000000-0000-0000-0000-000000000002';
  c_paid  constant uuid := '20000000-0000-0000-0000-000000000003';
  c_void  constant uuid := '20000000-0000-0000-0000-000000000004';
  c_admin constant uuid := '11111111-1111-1111-1111-111111111111';
  v_inv   record;
begin
  for v_inv in
    select i.id, i.invoice_date, i.paid_on
      from public.invoices i
     where i.id::text like 'f1000000-%'
       and exists (
         select 1 from public.invoices_updates u
          where u.invoice_id = i.id
            and u.changed_by is null
       )
  loop
    update public.invoices_updates
       set changed_by = c_admin,
           created_at = case
             when new_status_id in (c_draft, c_sent, c_void)
               then v_inv.invoice_date::timestamp at time zone 'America/Edmonton'
             when new_status_id = c_paid
               then coalesce(v_inv.paid_on, v_inv.invoice_date)::timestamp at time zone 'America/Edmonton'
             else created_at
           end
     where invoice_id = v_inv.id
       and changed_by is null;
  end loop;
end;
$$;
```

4. Edit `supabase/config.jsonc`:
   - Find (anchor line `"./seeds/26_recurring_cleaning_jobs.sql"`):

```jsonc
        "./seeds/25_cleaners_hours.sql",
        "./seeds/26_recurring_cleaning_jobs.sql"
      ]
```

   - Replace with:

```jsonc
        "./seeds/25_cleaners_hours.sql",
        "./seeds/26_recurring_cleaning_jobs.sql",
        "./seeds/27_cleaning_job_updates.sql",
        "./seeds/28_invoices_updates.sql"
      ]
```

#### Step 4. Update `cleaning_job_updates.test.sql`, `invoice_statuses.test.sql`, `payments.test.sql`, and create `invoices_updates.test.sql`

1. Replace `supabase/tests/database/cleaning_job_updates.test.sql` with exactly this content (find the whole file or overwrite — since every assertion changes from `description` to `(old_status_id, new_status_id, changed_by, created_at)`):

```sql
-- pgTAP: cleaning_job_updates status tracking, RLS, triggers, constraints (T3C-B120).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('dddddddd-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sam@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000003'
  where id = 'dddddddd-0000-0000-0000-00000000000d';

-- Fixture rows, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');
insert into public.contacts (id, client_id, first_name, last_name, contact_no)
values ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'Pat', 'Lee', '555-0100');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code)
values ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Testville', 'AB', 'T5A0A1', 'CA');
insert into public.cleaning_types (id, name) values ('c7000000-0000-0000-0000-000000000001', 'Regular');

-- 1-3: schema, RLS enabled, anon denied.
select ok(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'cleaning_job_updates' and column_name = 'description'
  ),
  'description column was removed from cleaning_job_updates'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.cleaning_job_updates'::regclass),
  'cleaning_job_updates has RLS enabled'
);
set local role anon;
select throws_ok(
  $$select count(*) from public.cleaning_job_updates$$,
  '42501',
  null,
  'anon is denied select on cleaning_job_updates'
);
reset role;

-- 4-9: Act as Carol (Admin): INSERT on cleaning_jobs records null -> Booked with Carol as changed_by;
-- set_cleaning_job_status records Booked -> Confirmed; direct client writes are denied.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select lives_ok(
  $$insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate)
    values (
      'c3000000-0000-0000-0000-000000000001',
      '2026-12-28 09:00:00+00',
      'c1000000-0000-0000-0000-000000000001',
      'c6000000-0000-0000-0000-000000000001',
      'c2000000-0000-0000-0000-000000000001',
      2, 1, 50.00
    )$$,
  'Admin can insert a cleaning job'
);
select is(
  (select (old_status_id is null, new_status_id, changed_by)::text
     from public.cleaning_job_updates
    where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001'),
  '(t,10000000-0000-0000-0000-000000000001,cccccccc-0000-0000-0000-00000000000c)',
  'initial cleaning_job_updates row captures null -> Booked and Carol as changed_by'
);
select lives_ok(
  $$select public.set_cleaning_job_status(
      'c3000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000002'
    )$$,
  'Admin transitions job from Booked to Confirmed'
);
select throws_ok(
  $$insert into public.cleaning_job_updates (cleaning_job_id, new_status_id)
    values ('c3000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003')$$,
  '42501',
  null,
  'Admin cannot insert directly into cleaning_job_updates'
);
select throws_ok(
  $$update public.cleaning_job_updates set old_status_id = null$$,
  '42501',
  null,
  'Admin cannot update cleaning_job_updates directly'
);
select throws_ok(
  $$delete from public.cleaning_job_updates$$,
  '42501',
  null,
  'Admin cannot delete from cleaning_job_updates directly'
);
reset role;

-- 10-13: Act as Sam (Super Admin): update_cleaning_job without status change adds no row; status change records Sam.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-00000000000d', true);

select lives_ok(
  $$select public.update_cleaning_job(
      'c3000000-0000-0000-0000-000000000001',
      jsonb_build_object(
        'schedule', '2026-12-28T09:00:00Z',
        'cleaning_status_id', '10000000-0000-0000-0000-000000000002',
        'cleaning_type_ids', array['c7000000-0000-0000-0000-000000000001'],
        'est_hours', 2,
        'rate', 60,
        'contact_id', 'c2000000-0000-0000-0000-000000000001',
        'property_id', 'c6000000-0000-0000-0000-000000000001',
        'notes', 'Unchanged status'
      )
    )$$,
  'update_cleaning_job with same status succeeds'
);
select is(
  (select count(*) from public.cleaning_job_updates where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001'),
  2::bigint,
  'unchanged status does not add a duplicate cleaning_job_updates row'
);
select lives_ok(
  $$select public.update_cleaning_job(
      'c3000000-0000-0000-0000-000000000001',
      jsonb_build_object(
        'schedule', '2026-12-28T09:00:00Z',
        'cleaning_status_id', '10000000-0000-0000-0000-000000000004',
        'cleaning_type_ids', array['c7000000-0000-0000-0000-000000000001'],
        'est_hours', 2,
        'rate', 60,
        'contact_id', 'c2000000-0000-0000-0000-000000000001',
        'property_id', 'c6000000-0000-0000-0000-000000000001'
      )
    )$$,
  'Super Admin updates status to Done'
);
select is(
  (select (old_status_id, new_status_id, changed_by)::text
     from public.cleaning_job_updates
    where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001'
    order by created_at desc, id desc
    limit 1),
  '(10000000-0000-0000-0000-000000000002,10000000-0000-0000-0000-000000000004,dddddddd-0000-0000-0000-00000000000d)',
  'latest cleaning_job_updates row records Confirmed -> Done and Sam as changed_by'
);
reset role;

-- 14-15: Act as Alice (User): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select count(*) from public.cleaning_job_updates where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001'),
  3::bigint,
  'a User can read cleaning_job_updates'
);
select throws_ok(
  $$insert into public.cleaning_job_updates (cleaning_job_id, new_status_id)
    values ('c3000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003')$$,
  '42501',
  null,
  'a User cannot insert into cleaning_job_updates'
);
reset role;

-- 16-17: Constraints and cascade delete (as owner).
select throws_ok(
  $$insert into public.cleaning_job_updates (cleaning_job_id, old_status_id, new_status_id)
    values ('c3000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001')$$,
  '23514',
  null,
  'old_status_id and new_status_id must differ'
);

delete from public.cleaning_jobs where id = 'c3000000-0000-0000-0000-000000000001';
select is(
  (select count(*) from public.cleaning_job_updates where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001'),
  0::bigint,
  'deleting a job deletes its cleaning_job_updates'
);

select * from finish();
rollback;
```

2. Edit `supabase/tests/database/invoice_statuses.test.sql`:
   - Find (anchor line `-- Required system statuses are installed by a migration`):

```sql
select results_eq(
  $$select name from public.invoice_statuses where id in ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000004') order by id$$,
  $$values ('Draft'), ('Sent'), ('Paid'), ('Void')$$,
  'required invoice statuses exist in lifecycle order'
);

insert into public.invoice_statuses (id, name) values
  ('20000000-0000-0000-0000-000000000001', 'Draft'),
  ('20000000-0000-0000-0000-000000000002', 'Sent'),
  ('20000000-0000-0000-0000-000000000003', 'Paid'),
  ('20000000-0000-0000-0000-000000000004', 'Void')
on conflict (id) do nothing;

select is(
  (select count(*) from public.invoice_statuses where id in ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000004')),
  4::bigint,
  'seeding twice creates no duplicate invoice statuses'
);
```

   - Replace with:

```sql
select results_eq(
  $$select name from public.invoice_statuses where id in ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000005') order by id$$,
  $$values ('Draft'), ('Sent'), ('Paid'), ('Void'), ('Partially Paid')$$,
  'required invoice statuses exist'
);

insert into public.invoice_statuses (id, name) values
  ('20000000-0000-0000-0000-000000000001', 'Draft'),
  ('20000000-0000-0000-0000-000000000002', 'Sent'),
  ('20000000-0000-0000-0000-000000000003', 'Paid'),
  ('20000000-0000-0000-0000-000000000004', 'Void'),
  ('20000000-0000-0000-0000-000000000005', 'Partially Paid')
on conflict (id) do nothing;

select is(
  (select count(*) from public.invoice_statuses where id in ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000005')),
  5::bigint,
  'seeding twice creates no duplicate invoice statuses'
);
```

3. Edit `supabase/tests/database/payments.test.sql`:
   - Find (anchor line `select plan(55);`):

```sql
select plan(55);
```

   - Replace with:

```sql
select plan(58);
```

   - Find (anchor line `  'partial payment leaves the invoice in Sent status'`):

```sql
select is(
  (select invoice_status_id from public.invoices where id = current_setting('test.inv3')::uuid),
  '20000000-0000-0000-0000-000000000002'::uuid,
  'partial payment leaves the invoice in Sent status'
);
```

   - Replace with:

```sql
select is(
  (select invoice_status_id from public.invoices where id = current_setting('test.inv3')::uuid),
  '20000000-0000-0000-0000-000000000005'::uuid,
  'partial payment transitions the invoice to Partially Paid status'
);
```

   - Find (anchor line `  $$select public.void_invoice(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 'Oops')$$,`):

```sql
select throws_ok(
  $$select public.void_invoice(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 'Oops')$$,
  '22023', null, 'cannot void a sent invoice while payments are recorded'
);
```

   - Replace with:

```sql
select throws_ok(
  $$select public.void_invoice(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000005', 'Oops')$$,
  '22023', null, 'cannot void a partially paid invoice while payments are recorded'
);
```

   - Find (anchor line `$$select public.mark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', current_date, 'Bank transfer'`):

```sql
select lives_ok(
  $$select public.mark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', current_date, 'Bank transfer', 'BAL-2', ' Final balance ')$$,
  'mark_invoice_paid records the remaining balance'
);
```

   - Replace with:

```sql
select lives_ok(
  $$select public.mark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000005', current_date, 'Bank transfer', 'BAL-2', ' Final balance ')$$,
  'mark_invoice_paid records the remaining balance'
);
```

   - Find (anchor line `'deleting a payment on a Paid invoice returns it to Sent, clears paid_on, and updates paid_amount'`):

```sql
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
```

   - Replace with:

```sql
select is(
  (select (invoice_status_id, paid_on, paid_amount)::text from public.invoices where id = current_setting('test.inv3')::uuid),
  '(20000000-0000-0000-0000-000000000005,,84.00)',
  'deleting the settling payment on a Paid invoice with another partial payment returns it to Partially Paid'
);
select is(
  (select sum(amount) from public.get_invoice_payments(current_setting('test.inv3')::uuid)),
  84.00::numeric,
  'the earlier partial payment remains intact'
);

-- Removing the last partial payment returns Partially Paid -> Sent.
select lives_ok(
  $$select public.delete_invoice_payment(current_setting('test.p1')::uuid)$$,
  'delete_invoice_payment removes the remaining partial payment'
);
select is(
  (select (invoice_status_id, paid_amount)::text from public.invoices where id = current_setting('test.inv3')::uuid),
  '(20000000-0000-0000-0000-000000000002,0.00)',
  'removing all partial payments moves Partially Paid back to Sent'
);
select lives_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 84.00, current_date - 2, 'Cash', 'DEP-1')$$,
  're-record partial payment to move back to Partially Paid'
);

-- 33-34: completing remaining balance from Partially Paid via record_invoice_payment transitions to Paid.
select lives_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000005', 126.00, current_date, 'Card', 'CARD-9')$$,
  'record_invoice_payment completes the invoice when paying the exact remaining balance'
);
```

4. Create `supabase/tests/database/invoices_updates.test.sql` with exactly this content:

```sql
-- pgTAP: invoices_updates RLS, triggers across Draft -> Sent -> Partially Paid -> Paid -> Sent (T3C-B120, T3C-F121).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
update public.company_billing_details set gst_percent = 5 where company_id = 'c0000000-0000-0000-0000-000000000001';
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');
insert into public.invoice_templates (id, company_id, template, draft)
values ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Inv</p>', false);

-- 1-2: RLS enabled, anon blocked.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoices_updates'::regclass),
  'invoices_updates has RLS enabled'
);
set local role anon;
select throws_ok(
  $$select count(*) from public.invoices_updates$$,
  '42501', null, 'anon is denied select on invoices_updates'
);
reset role;

-- 3-10: Carol drives Draft -> Sent -> Partially Paid -> Sent -> Partially Paid -> Paid -> Sent.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select set_config(
  'test.inv',
  public.save_invoice(
    null, null,
    'c0000000-0000-0000-0000-000000000001',
    'c1000000-0000-0000-0000-000000000001',
    null,
    'c8000000-0000-0000-0000-000000000001',
    '2026-12-26', null, null,
    '[{"description": "Clean", "quantity": 1, "unit_price": 100}]'::jsonb
  )::text,
  true
);
select is(
  (select (old_status_id is null, new_status_id, changed_by)::text
     from public.invoices_updates where invoice_id = current_setting('test.inv')::uuid),
  '(t,20000000-0000-0000-0000-000000000001,cccccccc-0000-0000-0000-00000000000c)',
  'creating a draft invoice logs null -> Draft with Carol as changed_by'
);

select public.issue_invoice(current_setting('test.inv')::uuid);
select set_config(
  'test.p1',
  public.record_invoice_payment(
    current_setting('test.inv')::uuid,
    '20000000-0000-0000-0000-000000000002',
    50.00,
    current_date
  )::text,
  true
);
select is(
  (select (old_status_id, new_status_id, changed_by)::text
     from public.invoices_updates
    where invoice_id = current_setting('test.inv')::uuid
    order by created_at desc, id desc limit 1),
  '(20000000-0000-0000-0000-000000000002,20000000-0000-0000-0000-000000000005,cccccccc-0000-0000-0000-00000000000c)',
  'partial payment logs Sent -> Partially Paid'
);

select public.delete_invoice_payment(current_setting('test.p1')::uuid);
select is(
  (select (old_status_id, new_status_id)::text
     from public.invoices_updates
    where invoice_id = current_setting('test.inv')::uuid
    order by created_at desc, id desc limit 1),
  '(20000000-0000-0000-0000-000000000005,20000000-0000-0000-0000-000000000002)',
  'removing all partial payments logs Partially Paid -> Sent'
);

select public.record_invoice_payment(
  current_setting('test.inv')::uuid,
  '20000000-0000-0000-0000-000000000002',
  50.00,
  current_date
);
select public.mark_invoice_paid(
  current_setting('test.inv')::uuid,
  '20000000-0000-0000-0000-000000000005',
  current_date
);
select is(
  (select (old_status_id, new_status_id)::text
     from public.invoices_updates
    where invoice_id = current_setting('test.inv')::uuid
    order by created_at desc, id desc limit 1),
  '(20000000-0000-0000-0000-000000000005,20000000-0000-0000-0000-000000000003)',
  'full settlement logs Partially Paid -> Paid'
);

-- Unmark paid records a single Paid -> Sent transition even when multiple payments are deleted.
select public.unmark_invoice_paid(
  current_setting('test.inv')::uuid,
  '20000000-0000-0000-0000-000000000003'
);
select is(
  (select count(*) from public.invoices_updates where invoice_id = current_setting('test.inv')::uuid),
  7::bigint,
  'unmark_invoice_paid logs a single Paid -> Sent transition without extra Partially Paid noise'
);
select is(
  (select (old_status_id, new_status_id)::text
     from public.invoices_updates
    where invoice_id = current_setting('test.inv')::uuid
    order by created_at desc, id desc limit 1),
  '(20000000-0000-0000-0000-000000000003,20000000-0000-0000-0000-000000000002)',
  'latest row after unmark_invoice_paid is Paid -> Sent'
);

select throws_ok(
  $$insert into public.invoices_updates (invoice_id, new_status_id)
    values (current_setting('test.inv')::uuid, '20000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'Admin cannot insert directly into invoices_updates'
);
select throws_ok(
  $$delete from public.invoices_updates$$,
  '42501', null, 'Admin cannot delete from invoices_updates directly'
);
reset role;

-- 11-12: Alice (User) can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select count(*) from public.invoices_updates where invoice_id = current_setting('test.inv')::uuid),
  7::bigint,
  'User can read invoices_updates'
);
select throws_ok(
  $$insert into public.invoices_updates (invoice_id, new_status_id)
    values (current_setting('test.inv')::uuid, '20000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'User cannot insert into invoices_updates'
);
reset role;

-- 13: check constraint forbids no-op old = new status.
select throws_ok(
  $$insert into public.invoices_updates (invoice_id, old_status_id, new_status_id)
    values (current_setting('test.inv')::uuid, '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'old_status_id and new_status_id must differ'
);

select * from finish();
rollback;
```

#### Step 5. Reset local DB, regenerate types, and run database tests

```bash
pnpm db:reset && pnpm test:db
```

**Gate:** `pnpm db:reset && pnpm test:db`
**Expect:** `db:reset` completes without error, regenerates `src/types/database.types.ts` (containing `cleaning_job_updates` with `old_status_id`, `new_status_id`, `changed_by` and `invoices_updates`), and `pnpm test:db` passes all suites with exit code 0. On any failure, **stop and report**.

---

### Phase 2: Frontend `Partially Paid` status support

#### Step 6. Add `PARTIALLY_PAID_STATUS_ID` to `invoiceStatus` constants & tests

1. Edit `src/shared/invoice-check/invoiceStatus.ts`:
   - Find (anchor line `// The four invoice statuses: fixed ids from supabase/seeds/20_invoice_statuses.sql (see 0022).`):

```ts
// The four invoice statuses: fixed ids from supabase/seeds/20_invoice_statuses.sql (see 0022).
export const DRAFT_STATUS_ID = '20000000-0000-0000-0000-000000000001'
export const SENT_STATUS_ID = '20000000-0000-0000-0000-000000000002'
export const PAID_STATUS_ID = '20000000-0000-0000-0000-000000000003'
export const VOID_STATUS_ID = '20000000-0000-0000-0000-000000000004'
```

   - Replace with:

```ts
// The five invoice statuses: fixed ids from supabase/seeds/20_invoice_statuses.sql (see 0022, 0100).
export const DRAFT_STATUS_ID = '20000000-0000-0000-0000-000000000001'
export const SENT_STATUS_ID = '20000000-0000-0000-0000-000000000002'
export const PAID_STATUS_ID = '20000000-0000-0000-0000-000000000003'
export const VOID_STATUS_ID = '20000000-0000-0000-0000-000000000004'
export const PARTIALLY_PAID_STATUS_ID = '20000000-0000-0000-0000-000000000005'
```

   - Find (anchor line `/** Every status, in life-cycle order (the order of the status filter). */`):

```ts
/** Every status, in life-cycle order (the order of the status filter). */
export const INVOICE_STATUSES: readonly InvoiceStatus[] = [
  { id: DRAFT_STATUS_ID, name: 'Draft', motif: 'default' },
  { id: SENT_STATUS_ID, name: 'Sent', motif: 'blue' },
  { id: PAID_STATUS_ID, name: 'Paid', motif: 'green' },
  { id: VOID_STATUS_ID, name: 'Void', motif: 'red' },
]
```

   - Replace with:

```ts
/** Every status, in life-cycle order (the order of the status filter). */
export const INVOICE_STATUSES: readonly InvoiceStatus[] = [
  { id: DRAFT_STATUS_ID, name: 'Draft', motif: 'default' },
  { id: SENT_STATUS_ID, name: 'Sent', motif: 'blue' },
  { id: PARTIALLY_PAID_STATUS_ID, name: 'Partially Paid', motif: 'orange' },
  { id: PAID_STATUS_ID, name: 'Paid', motif: 'green' },
  { id: VOID_STATUS_ID, name: 'Void', motif: 'red' },
]
```

2. Edit `src/features/invoices/utils/invoiceStatus.ts`:
   - Find (anchor line `  PAID_STATUS_ID,`):

```ts
  INVOICE_STATUSES,
  PAID_STATUS_ID,
  SENT_STATUS_ID,
```

   - Replace with:

```ts
  INVOICE_STATUSES,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
```

3. Edit `src/features/invoices/utils/invoiceStatus.test.ts`:
   - Find (anchor line `  it('lists Draft, Sent, Paid and Void in life-cycle order', () => {`):

```ts
  it('lists Draft, Sent, Paid and Void in life-cycle order', () => {
    expect(INVOICE_STATUSES.map((status) => status.name)).toEqual(['Draft', 'Sent', 'Paid', 'Void'])
  })
```

   - Replace with:

```ts
  it('lists Draft, Sent, Partially Paid, Paid and Void in life-cycle order', () => {
    expect(INVOICE_STATUSES.map((status) => status.name)).toEqual([
      'Draft',
      'Sent',
      'Partially Paid',
      'Paid',
      'Void',
    ])
  })
```

#### Step 7. Update invoice payment components and list to handle `PARTIALLY_PAID_STATUS_ID`

1. Edit `src/features/invoices/components/InvoiceActions.tsx`:
   - Find (anchor line `  PAID_STATUS_ID,`):

```ts
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  type InvoiceRef,
```

   - Replace with:

```ts
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  type InvoiceRef,
```

   - Find (anchor line `  if (canChange && status === SENT_STATUS_ID) {`):

```ts
  if (canChange && status === SENT_STATUS_ID) {
    buttons.push(
      action('Mark paid', <DollarOutlined />, () => {
        setMarkingPaid(true)
      }),
    )
  }
```

   - Replace with:

```ts
  if (canChange && (status === SENT_STATUS_ID || status === PARTIALLY_PAID_STATUS_ID)) {
    buttons.push(
      action('Mark paid', <DollarOutlined />, () => {
        setMarkingPaid(true)
      }),
    )
  }
```

2. Edit `src/features/invoices/components/InvoiceActions.test.tsx`:
   - Find (anchor line `  PAID_STATUS_ID,` in `InvoiceActions.test.tsx`):

```ts
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
```

   - Replace with:

```ts
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
```

   - Find (anchor line `    [SENT_STATUS_ID, ['View', 'Mark paid', 'Void']],`):

```ts
    [DRAFT_STATUS_ID, ['View', 'Edit', 'Void']],
    [SENT_STATUS_ID, ['View', 'Mark paid', 'Void']],
    [PAID_STATUS_ID, ['View', 'Unmark paid']],
    [VOID_STATUS_ID, ['View']],
```

   - Replace with:

```ts
    [DRAFT_STATUS_ID, ['View', 'Edit', 'Void']],
    [SENT_STATUS_ID, ['View', 'Mark paid', 'Void']],
    [PARTIALLY_PAID_STATUS_ID, ['View', 'Mark paid']],
    [PAID_STATUS_ID, ['View', 'Unmark paid']],
    [VOID_STATUS_ID, ['View']],
```

3. Edit `src/features/invoices/components/MarkPaidModal.tsx`:
   - Find (anchor line `import { SENT_STATUS_ID, type InvoiceRef }`):

```ts
import { SENT_STATUS_ID, type InvoiceRef } from '@/features/invoices/utils/invoiceStatus'
```

   - Replace with:

```ts
import {
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  type InvoiceRef,
} from '@/features/invoices/utils/invoiceStatus'
```

   - Find (anchor line `  const isAlreadySettled =`):

```ts
  const isAlreadySettled =
    invoice.status_id !== SENT_STATUS_ID || (invoiceTotal > 0 && remainingBalance <= 0)
```

   - Replace with:

```ts
  const isPayable =
    invoice.status_id === SENT_STATUS_ID || invoice.status_id === PARTIALLY_PAID_STATUS_ID
  const isAlreadySettled = !isPayable || (invoiceTotal > 0 && remainingBalance <= 0)
```

   - Find (anchor line `    return \`\${String(nextPercent)}% paid of total`):

```ts
    return `${String(nextPercent)}% paid of total · ${formatCad(nextRemaining)} remaining (invoice stays Sent)`
```

   - Replace with:

```ts
    return `${String(nextPercent)}% paid of total · ${formatCad(nextRemaining)} remaining (invoice status: Partially Paid)`
```

4. Edit `src/features/invoices/components/MarkPaidModal.test.tsx`:
   - Find (anchor line `import { SENT_STATUS_ID }`):

```ts
import { SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
```

   - Replace with:

```ts
import { PARTIALLY_PAID_STATUS_ID, SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
```

   - Find (anchor line `  it('blocks payment submission when the invoice is already settled', () => {`):

```ts
  it('allows settling a Partially Paid invoice', async () => {
    const onClose = vi.fn()
    render(
      <MarkPaidModal
        invoice={{ ...invoice, status_id: PARTIALLY_PAID_STATUS_ID, paid_amount: 50 }}
        onClose={onClose}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Mark as fully paid' }))
    await waitFor(() => {
      expect(markMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          invoiceId: 'i1',
          expectedStatusId: PARTIALLY_PAID_STATUS_ID,
        }),
      )
    })
  })

  it('blocks payment submission when the invoice is already settled', () => {
```

   Wait — use the exact find target in `MarkPaidModal.test.tsx`!
   - Find:

```ts
  it('blocks payment submission when the invoice is already settled', () => {
```

   - Replace with:

```ts
  it('allows settling a Partially Paid invoice', async () => {
    const onClose = vi.fn()
    render(
      <MarkPaidModal
        invoice={{ ...invoice, status_id: PARTIALLY_PAID_STATUS_ID, paid_amount: 50 }}
        onClose={onClose}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Mark as fully paid' }))
    await waitFor(() => {
      expect(markMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          invoiceId: 'i1',
          expectedStatusId: PARTIALLY_PAID_STATUS_ID,
        }),
      )
    })
  })

  it('blocks payment submission when the invoice is already settled', () => {
```

5. Edit `src/features/invoices/components/InvoicePaymentsSection.tsx`:
   - Find (anchor line `  PAID_STATUS_ID,` in `InvoicePaymentsSection.tsx`):

```ts
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
```

   - Replace with:

```ts
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
```

   - Find (anchor line `  const confirmRemove = (payment: InvoicePayment) => {`):

```ts
  const confirmRemove = (payment: InvoicePayment) => {
    const returningToSent = invoice.invoice_status_id === PAID_STATUS_ID
    modal.confirm({
      title: `Remove ${formatCad(payment.amount)} payment?`,
      content: returningToSent
        ? `Removing this payment from ${formatInvoiceDate(payment.paid_on)} will return invoice ${invoice.invoice_number} to Sent.`
        : `This removes the payment recorded on ${formatInvoiceDate(payment.paid_on)}.`,
```

   - Replace with:

```ts
  const confirmRemove = (payment: InvoicePayment) => {
    const remainingPayments = payments.length - 1
    const content =
      invoice.invoice_status_id === PAID_STATUS_ID
        ? remainingPayments > 0
          ? `Removing this payment from ${formatInvoiceDate(payment.paid_on)} will return invoice ${invoice.invoice_number} to Partially Paid.`
          : `Removing this payment from ${formatInvoiceDate(payment.paid_on)} will return invoice ${invoice.invoice_number} to Sent.`
        : invoice.invoice_status_id === PARTIALLY_PAID_STATUS_ID && remainingPayments === 0
          ? `Removing the last payment from ${formatInvoiceDate(payment.paid_on)} will return invoice ${invoice.invoice_number} to Sent.`
          : `This removes the payment recorded on ${formatInvoiceDate(payment.paid_on)}.`
    modal.confirm({
      title: `Remove ${formatCad(payment.amount)} payment?`,
      content,
```

   - Find (anchor line `canChange && invoice.invoice_status_id === SENT_STATUS_ID && remaining > 0`):

```tsx
          canChange && invoice.invoice_status_id === SENT_STATUS_ID && remaining > 0 ? (
```

   - Replace with:

```tsx
          canChange &&
          (invoice.invoice_status_id === SENT_STATUS_ID ||
            invoice.invoice_status_id === PARTIALLY_PAID_STATUS_ID) &&
          remaining > 0 ? (
```

6. Edit `src/features/invoices/components/InvoicePaymentsSection.test.tsx`:
   - Find (anchor line `  PAID_STATUS_ID,` in `InvoicePaymentsSection.test.tsx`):

```ts
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
```

   - Replace with:

```ts
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
```

   - Find (anchor line `  it('hides edit controls on a Void invoice', () => {`):

```ts
  it('supports Partially Paid invoices and warns when removing the last partial payment returns to Sent', async () => {
    render(
      <InvoicePaymentsSection
        invoice={{ ...SENT_INVOICE, invoice_status_id: PARTIALLY_PAID_STATUS_ID }}
        payments={PAYMENTS}
        isLoading={false}
      />,
    )
    expect(screen.getByRole('button', { name: /Record payment/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove $80.00 payment' }))
    expect(confirm.mock.calls[0]?.[0]?.content).toContain('return invoice TT-20261201-01 to Sent')
  })

  it('hides edit controls on a Void invoice', () => {
```

   Wait — use exact find target in `InvoicePaymentsSection.test.tsx`!
   - Find:

```ts
  it('hides edit controls on a Void invoice', () => {
```

   - Replace with:

```ts
  it('supports Partially Paid invoices and warns when removing the last partial payment returns to Sent', async () => {
    render(
      <InvoicePaymentsSection
        invoice={{ ...SENT_INVOICE, invoice_status_id: PARTIALLY_PAID_STATUS_ID }}
        payments={PAYMENTS}
        isLoading={false}
      />,
    )
    expect(screen.getByRole('button', { name: /Record payment/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove $80.00 payment' }))
    expect(confirm.mock.calls[0]?.[0]?.content).toContain('return invoice TT-20261201-01 to Sent')
  })

  it('hides edit controls on a Void invoice', () => {
```

7. Edit `src/features/invoices/pages/InvoiceList.tsx` and `.test.tsx`:
   - In `src/features/invoices/pages/InvoiceList.tsx`, find (anchor line `import { InvoiceStatusTag }`):

```ts
import {
  INVOICE_STATUSES,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'
```

   - Replace with:

```ts
import {
  INVOICE_STATUSES,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'
```

   - In `src/features/invoices/pages/InvoiceList.tsx`, find (anchor line `            const hasPartial =`):

```tsx
            const hasPartial =
              record.status_id === SENT_STATUS_ID &&
              record.paid_amount > 0 &&
              record.paid_amount < record.total &&
              record.total > 0
```

   - Replace with:

```tsx
            const hasPartial =
              (record.status_id === SENT_STATUS_ID ||
                record.status_id === PARTIALLY_PAID_STATUS_ID) &&
              record.paid_amount > 0 &&
              record.paid_amount < record.total &&
              record.total > 0
```

   - In `src/features/invoices/pages/InvoiceList.test.tsx`, find (anchor line `  PAID_STATUS_ID,`):

```ts
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
```

   - Replace with:

```ts
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
```

   - In `src/features/invoices/pages/InvoiceList.test.tsx`, find (anchor line `  it('shows partial payment progress on a Sent invoice when paid_amount > 0', () => {`):

```ts
  it('shows partial payment progress on a Sent invoice when paid_amount > 0', () => {
    useInvoices.mockReturnValue({
      data: {
        rows: [row({ id: 'i2', status_id: SENT_STATUS_ID, total: 200, paid_amount: 80 })],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderAt('/invoices')
    expect(screen.getByText('40% paid ($80.00)')).toBeInTheDocument()
  })
```

   - Replace with:

```ts
  it('shows partial payment progress on a Partially Paid invoice when paid_amount > 0', () => {
    useInvoices.mockReturnValue({
      data: {
        rows: [
          row({ id: 'i2', status_id: PARTIALLY_PAID_STATUS_ID, total: 200, paid_amount: 80 }),
        ],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderAt('/invoices')
    expect(screen.getByText('Partially Paid')).toBeInTheDocument()
    expect(screen.getByText('40% paid ($80.00)')).toBeInTheDocument()
  })
```

8. Edit `src/shared/invoice-check/ExistingInvoicesNotice.tsx`:
   - Find (anchor line `import {` followed by `DRAFT_STATUS_ID,`):

```ts
import {
  DRAFT_STATUS_ID,
  invoiceStatus,
  PAID_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
```

   - Replace with:

```ts
import {
  DRAFT_STATUS_ID,
  invoiceStatus,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
```

   - Find (anchor line `  const hasPaid = invoices.some((row) => row.status_id === PAID_STATUS_ID)`):

```ts
  const hasPaid = invoices.some((row) => row.status_id === PAID_STATUS_ID)
```

   - Replace with:

```ts
  const hasPaid = invoices.some(
    (row) => row.status_id === PAID_STATUS_ID || row.status_id === PARTIALLY_PAID_STATUS_ID,
  )
```

**Gate:** `pnpm typecheck && pnpm lint && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`
**Expect:** Typecheck, lint, and all Vitest tests pass with exit code 0.

---

### Phase 3: Reusable `src/shared/status-stepper/` component, data fetchers, hooks, and tests

#### Step 8. Create `src/shared/status-stepper/lifecycleStatus.ts` and `lifecycleStatus.test.ts`

1. Create `src/shared/status-stepper/lifecycleStatus.ts` with exactly this content:

```ts
import { formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'
import {
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'

export const BOOKED_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000001'
export const CONFIRMED_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000002'
export const IN_PROGRESS_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000003'
export const DONE_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000004'

const CLEANING_STEP_IDS = [
  BOOKED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
] as const

const CLEANING_STEP_NAMES: Record<string, number> = {
  Booked: 0,
  Confirmed: 1,
  'In Progress': 2,
  Done: 3,
}

export type LifecycleStepKey =
  | 'booked'
  | 'confirmed'
  | 'in_progress'
  | 'done'
  | 'awaiting_payment'
  | 'partially_paid'
  | 'fully_paid'

export type LifecycleStepState = 'finish' | 'process' | 'wait' | 'error'

export interface LifecycleStepView {
  key: LifecycleStepKey
  title: string
  status: LifecycleStepState
  dateText?: string
}

export interface CleaningJobUpdateRecord {
  id: string
  cleaning_job_id: string
  old_status_id: string | null
  new_status_id: string
  changed_by: string | null
  created_at: string
}

export interface InvoiceUpdateRecord {
  id: string
  invoice_id: string
  old_status_id: string | null
  new_status_id: string
  changed_by: string | null
  created_at: string
}

export interface LifecycleJobSummary {
  id: string
  cleaning_status_id?: string | null
  status_name?: string | null
  created_at?: string | null
}

export interface LifecycleInvoiceSummary {
  id: string
  status_id: string
  paid_on?: string | null
  paid_amount?: number | null
  total?: number | null
  invoice_date?: string | null
}

const BASE_CLEANING_STEPS: readonly { key: LifecycleStepKey; title: string }[] = [
  { key: 'booked', title: 'Booked' },
  { key: 'confirmed', title: 'Confirmed' },
  { key: 'in_progress', title: 'In Progress' },
  { key: 'done', title: 'Done' },
]

/** Formats a timestamptz value as a calendar date in the user's time zone, e.g. "Dec 26, 2026". */
export function formatTimestampDate(timestamp: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(timestamp))
}

function resolveCleaningStepIndex(job: LifecycleJobSummary): number | null {
  if (job.cleaning_status_id) {
    const byId = CLEANING_STEP_IDS.indexOf(
      job.cleaning_status_id as (typeof CLEANING_STEP_IDS)[number],
    )
    if (byId >= 0) return byId
  }
  if (job.status_name && job.status_name in CLEANING_STEP_NAMES) {
    return CLEANING_STEP_NAMES[job.status_name] ?? null
  }
  return null
}

/** Picks the primary non-void invoice for a job (Paid > Partially Paid > Sent > Draft, newest first). */
export function pickActiveInvoice<T extends LifecycleInvoiceSummary>(
  invoices: readonly T[],
): T | null {
  const rank = (statusId: string) => {
    if (statusId === PAID_STATUS_ID) return 1
    if (statusId === PARTIALLY_PAID_STATUS_ID) return 2
    if (statusId === SENT_STATUS_ID) return 3
    if (statusId === VOID_STATUS_ID) return 5
    return 4
  }
  const active = invoices.filter((inv) => inv.status_id !== VOID_STATUS_ID)
  if (active.length === 0) return null
  return (
    [...active].sort((a, b) => {
      const rankDiff = rank(a.status_id) - rank(b.status_id)
      if (rankDiff !== 0) return rankDiff
      const dateDiff = (b.invoice_date ?? '').localeCompare(a.invoice_date ?? '')
      if (dateDiff !== 0) return dateDiff
      return b.id.localeCompare(a.id)
    })[0] ?? null
  )
}

/** Latest created_at per (jobId, cleaningStepIndex) from chronological cleaning_job_updates. */
function latestCleaningTimestampsByJob(
  updates: readonly CleaningJobUpdateRecord[],
): Map<string, Map<number, string>> {
  const byJob = new Map<string, Map<number, string>>()
  for (const row of updates) {
    const stepIndex = CLEANING_STEP_IDS.indexOf(
      row.new_status_id as (typeof CLEANING_STEP_IDS)[number],
    )
    if (stepIndex < 0) continue
    let jobMap = byJob.get(row.cleaning_job_id)
    if (!jobMap) {
      jobMap = new Map<number, string>()
      byJob.set(row.cleaning_job_id, jobMap)
    }
    const existing = jobMap.get(stepIndex)
    if (!existing || new Date(row.created_at).getTime() >= new Date(existing).getTime()) {
      jobMap.set(stepIndex, row.created_at)
    }
  }
  return byJob
}

function aggregateCleaningTimestamp(
  jobs: readonly LifecycleJobSummary[],
  byJob: Map<string, Map<number, string>>,
  stepIndex: number,
): string | undefined {
  let latest: string | undefined
  for (const job of jobs) {
    const ts = byJob.get(job.id)?.get(stepIndex)
    if (!ts) continue
    if (!latest || new Date(ts).getTime() > new Date(latest).getTime()) {
      latest = ts
    }
  }
  return latest
}

/** Latest created_at per invoice status id from chronological invoices_updates. */
function latestInvoiceStatusTimestamps(updates: readonly InvoiceUpdateRecord[]): Map<string, string> {
  const byStatus = new Map<string, string>()
  for (const row of updates) {
    const existing = byStatus.get(row.new_status_id)
    if (!existing || new Date(row.created_at).getTime() >= new Date(existing).getTime()) {
      byStatus.set(row.new_status_id, row.created_at)
    }
  }
  return byStatus
}

export interface BuildLifecycleStepsInput {
  jobs: readonly LifecycleJobSummary[]
  jobUpdates: readonly CleaningJobUpdateRecord[]
  invoice?: LifecycleInvoiceSummary | null
  invoiceUpdates?: readonly InvoiceUpdateRecord[]
  timeZone: string
}

/**
 * Computes the lifecycle steps (`Booked`, `Confirmed`, `In Progress`, `Done`, `Awaiting Payment`,
 * optional `Partially Paid`, and `Fully Paid`) and transition dates for View Cleaning Job and
 * View Invoice.
 */
export function buildJobLifecycleSteps({
  jobs,
  jobUpdates,
  invoice,
  invoiceUpdates = [],
  timeZone,
}: BuildLifecycleStepsInput): { current: number; steps: LifecycleStepView[] } {
  const jobIndices = jobs
    .map(resolveCleaningStepIndex)
    .filter((index): index is number => index !== null)
  const minJobStep = jobIndices.length > 0 ? Math.min(...jobIndices) : null
  const byJob = latestCleaningTimestampsByJob(jobUpdates)
  const invByStatus = latestInvoiceStatusTimestamps(invoiceUpdates)

  const isPaid =
    invoice?.status_id === PAID_STATUS_ID ||
    (invoice !== null &&
      invoice !== undefined &&
      (invoice.status_id === SENT_STATUS_ID || invoice.status_id === PARTIALLY_PAID_STATUS_ID) &&
      (invoice.total ?? 0) > 0 &&
      (invoice.paid_amount ?? 0) >= (invoice.total ?? 0))

  const isPartiallyPaid =
    !isPaid &&
    (invoice?.status_id === PARTIALLY_PAID_STATUS_ID ||
      (invoice?.status_id === SENT_STATUS_ID && (invoice.paid_amount ?? 0) > 0))

  const isSent = !isPaid && !isPartiallyPaid && invoice?.status_id === SENT_STATUS_ID
  const isVoid = invoice?.status_id === VOID_STATUS_ID

  const sentTs = invByStatus.get(SENT_STATUS_ID)
  const partialTs = invByStatus.get(PARTIALLY_PAID_STATUS_ID)
  const paidTs = invByStatus.get(PAID_STATUS_ID)

  const sentDateText = sentTs ? formatTimestampDate(sentTs, timeZone) : undefined
  const partialDateText = partialTs ? formatTimestampDate(partialTs, timeZone) : undefined
  const paidDateText = paidTs
    ? formatTimestampDate(paidTs, timeZone)
    : invoice?.paid_on
      ? formatInvoiceDate(invoice.paid_on)
      : undefined

  // Include the Partially Paid milestone whenever the invoice is currently Partially Paid OR
  // passed through Partially Paid on its way to Paid.
  const showPartiallyPaidStep = isPartiallyPaid || (isPaid && partialTs !== undefined)

  const definitions: { key: LifecycleStepKey; title: string }[] = [
    ...BASE_CLEANING_STEPS,
    { key: 'awaiting_payment', title: 'Awaiting Payment' },
    ...(showPartiallyPaidStep
      ? [{ key: 'partially_paid' as const, title: 'Partially Paid' }]
      : []),
    { key: 'fully_paid', title: 'Fully Paid' },
  ]

  if (isVoid) {
    const steps: LifecycleStepView[] = definitions.map((step, index) => {
      if (index <= 3) {
        const reached = minJobStep !== null && index <= minJobStep
        const ts = reached ? aggregateCleaningTimestamp(jobs, byJob, index) : undefined
        return {
          ...step,
          status: reached ? 'finish' : 'wait',
          dateText: ts ? formatTimestampDate(ts, timeZone) : undefined,
        }
      }
      if (step.key === 'awaiting_payment') {
        return {
          ...step,
          status: 'error',
          dateText: sentDateText ? `${sentDateText} (Voided)` : 'Voided',
        }
      }
      return { ...step, status: 'wait' }
    })
    return { current: 4, steps }
  }

  const fullyPaidIndex = definitions.length - 1
  const partiallyPaidIndex = showPartiallyPaidStep ? 5 : -1
  const effectiveIndex = isPaid
    ? fullyPaidIndex
    : isPartiallyPaid
      ? partiallyPaidIndex
      : isSent
        ? 4
        : (minJobStep ?? -1)

  const steps: LifecycleStepView[] = definitions.map((step, index) => {
    let status: LifecycleStepState
    if (effectiveIndex < 0) {
      status = 'wait'
    } else if (isPaid || index < effectiveIndex) {
      status = 'finish'
    } else if (index === effectiveIndex) {
      status = 'process'
    } else {
      status = 'wait'
    }

    let dateText: string | undefined
    if (index <= 3 && effectiveIndex >= index) {
      const ts = aggregateCleaningTimestamp(jobs, byJob, index)
      if (ts) dateText = formatTimestampDate(ts, timeZone)
    } else if (step.key === 'awaiting_payment' && (isSent || isPartiallyPaid || isPaid)) {
      dateText = sentDateText
    } else if (step.key === 'partially_paid' && (isPartiallyPaid || isPaid)) {
      dateText = partialDateText
    } else if (step.key === 'fully_paid' && isPaid) {
      dateText = paidDateText
    }

    return { ...step, status, dateText }
  })

  return { current: effectiveIndex, steps }
}
```

2. Create `src/shared/status-stepper/lifecycleStatus.test.ts` with exactly this content:

```ts
import { describe, expect, it } from 'vitest'
import {
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
import {
  BOOKED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
  buildJobLifecycleSteps,
  pickActiveInvoice,
  type CleaningJobUpdateRecord,
  type InvoiceUpdateRecord,
} from '@/shared/status-stepper/lifecycleStatus'

function jobUpdate(
  jobId: string,
  newStatusId: string,
  createdAt: string,
): CleaningJobUpdateRecord {
  return {
    id: `${jobId}-${newStatusId}-${createdAt}`,
    cleaning_job_id: jobId,
    old_status_id: null,
    new_status_id: newStatusId,
    changed_by: 'u1',
    created_at: createdAt,
  }
}

function invUpdate(invoiceId: string, newStatusId: string, createdAt: string): InvoiceUpdateRecord {
  return {
    id: `${invoiceId}-${newStatusId}-${createdAt}`,
    invoice_id: invoiceId,
    old_status_id: null,
    new_status_id: newStatusId,
    changed_by: 'u1',
    created_at: createdAt,
  }
}

describe('buildJobLifecycleSteps', () => {
  it('marks Booked..Done from cleaning_job_updates and waits at Done for Draft invoices', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }],
      jobUpdates: [
        jobUpdate('j1', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z'),
        jobUpdate('j1', CONFIRMED_CLEANING_STATUS_ID, '2026-12-02T16:00:00Z'),
        jobUpdate('j1', IN_PROGRESS_CLEANING_STATUS_ID, '2026-12-05T16:00:00Z'),
        jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-05T20:00:00Z'),
      ],
      invoice: { id: 'i1', status_id: DRAFT_STATUS_ID },
      timeZone: 'America/Edmonton',
    })

    expect(result.current).toBe(3)
    expect(result.steps).toEqual([
      { key: 'booked', title: 'Booked', status: 'finish', dateText: 'Dec 1, 2026' },
      { key: 'confirmed', title: 'Confirmed', status: 'finish', dateText: 'Dec 2, 2026' },
      { key: 'in_progress', title: 'In Progress', status: 'finish', dateText: 'Dec 5, 2026' },
      { key: 'done', title: 'Done', status: 'process', dateText: 'Dec 5, 2026' },
      { key: 'awaiting_payment', title: 'Awaiting Payment', status: 'wait', dateText: undefined },
      { key: 'fully_paid', title: 'Fully Paid', status: 'wait', dateText: undefined },
    ])
  })

  it('hides undone future dates when a job moves backwards', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: CONFIRMED_CLEANING_STATUS_ID }],
      jobUpdates: [
        jobUpdate('j1', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z'),
        jobUpdate('j1', CONFIRMED_CLEANING_STATUS_ID, '2026-12-02T16:00:00Z'),
        jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-03T16:00:00Z'),
        jobUpdate('j1', CONFIRMED_CLEANING_STATUS_ID, '2026-12-04T16:00:00Z'),
      ],
      timeZone: 'UTC',
    })

    expect(result.current).toBe(1)
    expect(result.steps[1]).toEqual({
      key: 'confirmed',
      title: 'Confirmed',
      status: 'process',
      dateText: 'Dec 4, 2026',
    })
    expect(result.steps[3]).toEqual({
      key: 'done',
      title: 'Done',
      status: 'wait',
      dateText: undefined,
    })
  })

  it('shows Awaiting Payment as process with Sent transition date from invoices_updates', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }],
      jobUpdates: [jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-05T20:00:00Z')],
      invoice: { id: 'i1', status_id: SENT_STATUS_ID },
      invoiceUpdates: [invUpdate('i1', SENT_STATUS_ID, '2026-12-06T18:00:00Z')],
      timeZone: 'America/Edmonton',
    })

    expect(result.current).toBe(4)
    expect(result.steps).toHaveLength(6)
    expect(result.steps[4]).toEqual({
      key: 'awaiting_payment',
      title: 'Awaiting Payment',
      status: 'process',
      dateText: 'Dec 6, 2026',
    })
    expect(result.steps[5]).toEqual({
      key: 'fully_paid',
      title: 'Fully Paid',
      status: 'wait',
      dateText: undefined,
    })
  })

  it('inserts Partially Paid between Awaiting Payment and Fully Paid when Partially Paid', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }],
      jobUpdates: [jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-05T20:00:00Z')],
      invoice: { id: 'i1', status_id: PARTIALLY_PAID_STATUS_ID, paid_amount: 50, total: 100 },
      invoiceUpdates: [
        invUpdate('i1', SENT_STATUS_ID, '2026-12-06T18:00:00Z'),
        invUpdate('i1', PARTIALLY_PAID_STATUS_ID, '2026-12-07T18:00:00Z'),
      ],
      timeZone: 'America/Edmonton',
    })

    expect(result.current).toBe(5)
    expect(result.steps[4]).toEqual({
      key: 'awaiting_payment',
      title: 'Awaiting Payment',
      status: 'finish',
      dateText: 'Dec 6, 2026',
    })
    expect(result.steps[5]).toEqual({
      key: 'partially_paid',
      title: 'Partially Paid',
      status: 'process',
      dateText: 'Dec 7, 2026',
    })
    expect(result.steps[6]).toEqual({
      key: 'fully_paid',
      title: 'Fully Paid',
      status: 'wait',
      dateText: undefined,
    })
  })

  it('keeps Partially Paid step when a Partially Paid invoice settles to Paid', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }],
      jobUpdates: [jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-05T20:00:00Z')],
      invoice: { id: 'i1', status_id: PAID_STATUS_ID, paid_on: '2026-12-10' },
      invoiceUpdates: [
        invUpdate('i1', SENT_STATUS_ID, '2026-12-06T18:00:00Z'),
        invUpdate('i1', PARTIALLY_PAID_STATUS_ID, '2026-12-07T18:00:00Z'),
        invUpdate('i1', PAID_STATUS_ID, '2026-12-10T18:00:00Z'),
      ],
      timeZone: 'America/Edmonton',
    })

    expect(result.current).toBe(6)
    expect(result.steps.every((step) => step.status === 'finish')).toBe(true)
    expect(result.steps[5]?.dateText).toBe('Dec 7, 2026')
    expect(result.steps[6]?.dateText).toBe('Dec 10, 2026')
  })

  it('omits Partially Paid and falls back to paid_on when Sent went straight to Paid', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }],
      jobUpdates: [jobUpdate('j1', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z')],
      invoice: { id: 'i1', status_id: PAID_STATUS_ID, paid_on: '2026-12-08' },
      invoiceUpdates: [invUpdate('i1', SENT_STATUS_ID, '2026-12-06T18:00:00Z')],
      timeZone: 'America/Edmonton',
    })

    expect(result.current).toBe(5)
    expect(result.steps).toHaveLength(6)
    expect(result.steps[4]?.dateText).toBe('Dec 6, 2026')
    expect(result.steps[5]?.dateText).toBe('Dec 8, 2026')
  })

  it('aggregates multiple linked jobs using the latest transition date per milestone', () => {
    const result = buildJobLifecycleSteps({
      jobs: [
        { id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID },
        { id: 'j2', cleaning_status_id: DONE_CLEANING_STATUS_ID },
      ],
      jobUpdates: [
        jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z'),
        jobUpdate('j2', DONE_CLEANING_STATUS_ID, '2026-12-10T16:00:00Z'),
      ],
      invoice: { id: 'i1', status_id: SENT_STATUS_ID },
      invoiceUpdates: [invUpdate('i1', SENT_STATUS_ID, '2026-12-13T16:00:00Z')],
      timeZone: 'UTC',
    })

    expect(result.steps[3]?.dateText).toBe('Dec 10, 2026')
    expect(result.steps[4]?.dateText).toBe('Dec 13, 2026')
  })

  it('handles invoices with 0 linked jobs across Draft, Paid, and Void', () => {
    const draft = buildJobLifecycleSteps({
      jobs: [],
      jobUpdates: [],
      invoice: { id: 'i1', status_id: DRAFT_STATUS_ID },
      timeZone: 'UTC',
    })
    expect(draft.current).toBe(-1)
    expect(draft.steps.every((s) => s.status === 'wait')).toBe(true)

    const voided = buildJobLifecycleSteps({
      jobs: [],
      jobUpdates: [],
      invoice: { id: 'i1', status_id: VOID_STATUS_ID },
      invoiceUpdates: [invUpdate('i1', SENT_STATUS_ID, '2026-11-17T16:00:00Z')],
      timeZone: 'UTC',
    })
    expect(voided.steps[4]).toEqual({
      key: 'awaiting_payment',
      title: 'Awaiting Payment',
      status: 'error',
      dateText: 'Nov 17, 2026 (Voided)',
    })
  })
})

describe('pickActiveInvoice', () => {
  it('prefers Paid > Partially Paid > Sent > Draft and ignores Void', () => {
    expect(
      pickActiveInvoice([
        { id: '1', status_id: VOID_STATUS_ID, invoice_date: '2026-12-20' },
        { id: '2', status_id: DRAFT_STATUS_ID, invoice_date: '2026-12-19' },
        { id: '3', status_id: SENT_STATUS_ID, invoice_date: '2026-12-10' },
        { id: '4', status_id: PARTIALLY_PAID_STATUS_ID, invoice_date: '2026-12-09' },
      ])?.id,
    ).toBe('4')

    expect(
      pickActiveInvoice([
        { id: '1', status_id: PARTIALLY_PAID_STATUS_ID, invoice_date: '2026-12-20' },
        { id: '2', status_id: PAID_STATUS_ID, invoice_date: '2026-12-10' },
      ])?.id,
    ).toBe('2')
  })
})
```

#### Step 9. Create `fetchCleaningJobUpdates.ts` and `fetchInvoicesUpdates.ts` with tests

1. Create `src/shared/status-stepper/fetchCleaningJobUpdates.ts` with exactly this content:

```ts
import type { CleaningJobUpdateRecord } from '@/shared/status-stepper/lifecycleStatus'
import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Fetches chronological cleaning job status changes from `cleaning_job_updates` for 1 or N jobs.
 * Short-circuits to `[]` when `cleaningJobIds` is empty.
 */
export async function fetchCleaningJobUpdates(
  client: AppSupabaseClient,
  cleaningJobIds: readonly string[],
): Promise<CleaningJobUpdateRecord[]> {
  const uniqueIds = [...new Set(cleaningJobIds.filter((id) => id.trim() !== ''))]
  if (uniqueIds.length === 0) return []

  const { data, error } = await client
    .from('cleaning_job_updates')
    .select('id, cleaning_job_id, old_status_id, new_status_id, changed_by, created_at')
    .in('cleaning_job_id', uniqueIds)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw new Error(error.message)
  return data
}
```

2. Create `src/shared/status-stepper/fetchCleaningJobUpdates.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchCleaningJobUpdates } from '@/shared/status-stepper/fetchCleaningJobUpdates'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const secondOrder = vi.fn(() => Promise.resolve(result))
  const firstOrder = vi.fn(() => ({ order: secondOrder }))
  const inFn = vi.fn(() => ({ order: firstOrder }))
  const select = vi.fn(() => ({ in: inFn }))
  const from = vi.fn(() => ({ select }))
  return {
    client: { from } as unknown as AppSupabaseClient,
    from,
    select,
    inFn,
    firstOrder,
    secondOrder,
  }
}

describe('fetchCleaningJobUpdates', () => {
  it('returns an empty list without querying when no job ids are provided', async () => {
    const from = vi.fn()
    const client = { from } as unknown as AppSupabaseClient
    await expect(fetchCleaningJobUpdates(client, ['', '  '])).resolves.toEqual([])
    expect(from).not.toHaveBeenCalled()
  })

  it('deduplicates job ids and orders chronologically', async () => {
    const rows = [
      {
        id: 'u1',
        cleaning_job_id: 'j1',
        old_status_id: null,
        new_status_id: '10000000-0000-0000-0000-000000000001',
        changed_by: 'p1',
        created_at: '2026-12-01T10:00:00+00:00',
      },
    ]
    const { client, from, select, inFn, firstOrder, secondOrder } = clientReturning({
      data: rows,
      error: null,
    })

    await expect(fetchCleaningJobUpdates(client, ['j1', 'j2', 'j1'])).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('cleaning_job_updates')
    expect(select).toHaveBeenCalledWith(
      'id, cleaning_job_id, old_status_id, new_status_id, changed_by, created_at',
    )
    expect(inFn).toHaveBeenCalledWith('cleaning_job_id', ['j1', 'j2'])
    expect(firstOrder).toHaveBeenCalledWith('created_at', { ascending: true })
    expect(secondOrder).toHaveBeenCalledWith('id', { ascending: true })
  })

  it('throws the database error message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchCleaningJobUpdates(client, ['j1'])).rejects.toThrow('permission denied')
  })
})
```

3. Create `src/shared/status-stepper/fetchInvoicesUpdates.ts` with exactly this content:

```ts
import type { InvoiceUpdateRecord } from '@/shared/status-stepper/lifecycleStatus'
import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Fetches chronological invoice status changes from `invoices_updates` for 1 or N invoices.
 * Short-circuits to `[]` when `invoiceIds` is empty.
 */
export async function fetchInvoicesUpdates(
  client: AppSupabaseClient,
  invoiceIds: readonly string[],
): Promise<InvoiceUpdateRecord[]> {
  const uniqueIds = [...new Set(invoiceIds.filter((id) => id.trim() !== ''))]
  if (uniqueIds.length === 0) return []

  const { data, error } = await client
    .from('invoices_updates')
    .select('id, invoice_id, old_status_id, new_status_id, changed_by, created_at')
    .in('invoice_id', uniqueIds)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw new Error(error.message)
  return data
}
```

4. Create `src/shared/status-stepper/fetchInvoicesUpdates.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchInvoicesUpdates } from '@/shared/status-stepper/fetchInvoicesUpdates'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const secondOrder = vi.fn(() => Promise.resolve(result))
  const firstOrder = vi.fn(() => ({ order: secondOrder }))
  const inFn = vi.fn(() => ({ order: firstOrder }))
  const select = vi.fn(() => ({ in: inFn }))
  const from = vi.fn(() => ({ select }))
  return {
    client: { from } as unknown as AppSupabaseClient,
    from,
    select,
    inFn,
    firstOrder,
    secondOrder,
  }
}

describe('fetchInvoicesUpdates', () => {
  it('returns an empty list without querying when no invoice ids are provided', async () => {
    const from = vi.fn()
    const client = { from } as unknown as AppSupabaseClient
    await expect(fetchInvoicesUpdates(client, ['', '  '])).resolves.toEqual([])
    expect(from).not.toHaveBeenCalled()
  })

  it('deduplicates invoice ids and orders chronologically', async () => {
    const rows = [
      {
        id: 'iu1',
        invoice_id: 'i1',
        old_status_id: '20000000-0000-0000-0000-000000000001',
        new_status_id: '20000000-0000-0000-0000-000000000002',
        changed_by: 'p1',
        created_at: '2026-12-02T10:00:00+00:00',
      },
    ]
    const { client, from, select, inFn, firstOrder, secondOrder } = clientReturning({
      data: rows,
      error: null,
    })

    await expect(fetchInvoicesUpdates(client, ['i1', 'i2', 'i1'])).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('invoices_updates')
    expect(select).toHaveBeenCalledWith(
      'id, invoice_id, old_status_id, new_status_id, changed_by, created_at',
    )
    expect(inFn).toHaveBeenCalledWith('invoice_id', ['i1', 'i2'])
    expect(firstOrder).toHaveBeenCalledWith('created_at', { ascending: true })
    expect(secondOrder).toHaveBeenCalledWith('id', { ascending: true })
  })

  it('throws the database error message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchInvoicesUpdates(client, ['i1'])).rejects.toThrow('permission denied')
  })
})
```

#### Step 10. Create `useCleaningJobUpdates.ts`, `useInvoicesUpdates.ts`, and their tests

1. Create `src/shared/status-stepper/useCleaningJobUpdates.ts` with exactly this content:

```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchCleaningJobUpdates } from '@/shared/status-stepper/fetchCleaningJobUpdates'
import { supabase } from '@/shared/supabase'

/**
 * Loads `cleaning_job_updates` for 1 or N jobs under `['cleaning-jobs', ...]` so job and invoice
 * mutations automatically invalidate and refresh the stepper.
 */
export function useCleaningJobUpdates(
  cleaningJobIds: readonly string[],
  options: { enabled?: boolean } = {},
) {
  const uniqueIds = [...new Set(cleaningJobIds.filter((id) => id.trim() !== ''))].sort()
  const enabled = (options.enabled ?? true) && uniqueIds.length > 0

  return useQuery({
    queryKey: ['cleaning-jobs', 'updates', uniqueIds] as const,
    queryFn: enabled ? () => fetchCleaningJobUpdates(supabase, uniqueIds) : skipToken,
  })
}
```

2. Create `src/shared/status-stepper/useCleaningJobUpdates.test.tsx` with exactly this content:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCleaningJobUpdates } from '@/shared/status-stepper/useCleaningJobUpdates'

const fetchUpdatesMock = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/status-stepper/fetchCleaningJobUpdates', () => ({
  fetchCleaningJobUpdates: (...args: unknown[]) => fetchUpdatesMock(...args) as unknown,
}))

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useCleaningJobUpdates', () => {
  beforeEach(() => {
    fetchUpdatesMock.mockReset()
  })

  it('does not fetch when job ids are empty or disabled', () => {
    const empty = renderHook(() => useCleaningJobUpdates([]), { wrapper })
    expect(empty.result.current.fetchStatus).toBe('idle')

    const disabled = renderHook(() => useCleaningJobUpdates(['j1'], { enabled: false }), {
      wrapper,
    })
    expect(disabled.result.current.fetchStatus).toBe('idle')
    expect(fetchUpdatesMock).not.toHaveBeenCalled()
  })

  it('fetches deduplicated sorted job ids', async () => {
    const rows = [
      {
        id: 'u1',
        cleaning_job_id: 'j1',
        old_status_id: null,
        new_status_id: '10000000-0000-0000-0000-000000000001',
        changed_by: null,
        created_at: '2026-12-01T09:00:00Z',
      },
    ]
    fetchUpdatesMock.mockResolvedValue(rows)

    const { result } = renderHook(() => useCleaningJobUpdates(['j2', 'j1', 'j2']), {
      wrapper,
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchUpdatesMock).toHaveBeenCalledWith(expect.anything(), ['j1', 'j2'])
    expect(result.current.data).toEqual(rows)
  })
})
```

3. Create `src/shared/status-stepper/useInvoicesUpdates.ts` with exactly this content:

```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchInvoicesUpdates } from '@/shared/status-stepper/fetchInvoicesUpdates'
import { supabase } from '@/shared/supabase'

/**
 * Loads `invoices_updates` for 1 or N invoices under `['invoices', ...]` so invoice and payment
 * mutations automatically invalidate and refresh the stepper.
 */
export function useInvoicesUpdates(
  invoiceIds: readonly string[],
  options: { enabled?: boolean } = {},
) {
  const uniqueIds = [...new Set(invoiceIds.filter((id) => id.trim() !== ''))].sort()
  const enabled = (options.enabled ?? true) && uniqueIds.length > 0

  return useQuery({
    queryKey: ['invoices', 'updates', uniqueIds] as const,
    queryFn: enabled ? () => fetchInvoicesUpdates(supabase, uniqueIds) : skipToken,
  })
}
```

4. Create `src/shared/status-stepper/useInvoicesUpdates.test.tsx` with exactly this content:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useInvoicesUpdates } from '@/shared/status-stepper/useInvoicesUpdates'

const fetchUpdatesMock = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/status-stepper/fetchInvoicesUpdates', () => ({
  fetchInvoicesUpdates: (...args: unknown[]) => fetchUpdatesMock(...args) as unknown,
}))

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useInvoicesUpdates', () => {
  beforeEach(() => {
    fetchUpdatesMock.mockReset()
  })

  it('does not fetch when invoice ids are empty or disabled', () => {
    const empty = renderHook(() => useInvoicesUpdates([]), { wrapper })
    expect(empty.result.current.fetchStatus).toBe('idle')

    const disabled = renderHook(() => useInvoicesUpdates(['i1'], { enabled: false }), {
      wrapper,
    })
    expect(disabled.result.current.fetchStatus).toBe('idle')
    expect(fetchUpdatesMock).not.toHaveBeenCalled()
  })

  it('fetches deduplicated sorted invoice ids', async () => {
    const rows = [
      {
        id: 'iu1',
        invoice_id: 'i1',
        old_status_id: '20000000-0000-0000-0000-000000000001',
        new_status_id: '20000000-0000-0000-0000-000000000002',
        changed_by: null,
        created_at: '2026-12-01T09:00:00Z',
      },
    ]
    fetchUpdatesMock.mockResolvedValue(rows)

    const { result } = renderHook(() => useInvoicesUpdates(['i2', 'i1', 'i2']), {
      wrapper,
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchUpdatesMock).toHaveBeenCalledWith(expect.anything(), ['i1', 'i2'])
    expect(result.current.data).toEqual(rows)
  })
})
```

#### Step 11. Create `src/shared/status-stepper/StatusStepper.tsx` and `.test.tsx`

1. Create `src/shared/status-stepper/StatusStepper.tsx` with exactly this content:

```tsx
import { Card, Steps } from 'antd'
import { useMemo, type CSSProperties } from 'react'
import {
  buildJobLifecycleSteps,
  type CleaningJobUpdateRecord,
  type InvoiceUpdateRecord,
  type LifecycleInvoiceSummary,
  type LifecycleJobSummary,
} from '@/shared/status-stepper/lifecycleStatus'
import { useCleaningJobUpdates } from '@/shared/status-stepper/useCleaningJobUpdates'
import { useInvoicesUpdates } from '@/shared/status-stepper/useInvoicesUpdates'
import { DEFAULT_TIME_ZONE } from '@/shared/time-zone/timeZone'

export interface StatusStepperProps {
  /** Cleaning job(s) represented by the current screen (1 on View Cleaning Job, 0..N on View Invoice). */
  jobs: readonly LifecycleJobSummary[]
  /** Active invoice summary (from View Invoice or the job's active invoice). */
  invoice?: LifecycleInvoiceSummary | null
  /** Optional preloaded cleaning job updates; when omitted, fetched automatically for `jobs`. */
  jobUpdates?: readonly CleaningJobUpdateRecord[]
  /** Optional preloaded invoice updates; when omitted, fetched automatically for `invoice`. */
  invoiceUpdates?: readonly InvoiceUpdateRecord[]
  /** IANA time zone for formatting timestamp transition dates. */
  timeZone?: string
  /** Optional style overrides for the outer card container. */
  style?: CSSProperties
}

/**
 * Reusable lifecycle stepper (`Booked` -> `Confirmed` -> `In Progress` -> `Done` ->
 * `Awaiting Payment` -> optional `Partially Paid` -> `Fully Paid`) with transition dates.
 * Displayed at the top of the View Cleaning Job and View Invoice screens.
 */
export function StatusStepper({
  jobs,
  invoice,
  jobUpdates,
  invoiceUpdates,
  timeZone = DEFAULT_TIME_ZONE,
  style,
}: StatusStepperProps) {
  const jobIds = useMemo(() => jobs.map((job) => job.id), [jobs])
  const invoiceIds = useMemo(() => (invoice?.id ? [invoice.id] : []), [invoice?.id])

  const jobUpdatesQuery = useCleaningJobUpdates(jobIds, {
    enabled: jobUpdates === undefined && jobIds.length > 0,
  })
  const invoiceUpdatesQuery = useInvoicesUpdates(invoiceIds, {
    enabled: invoiceUpdates === undefined && invoiceIds.length > 0,
  })

  const resolvedJobUpdates = jobUpdates ?? jobUpdatesQuery.data ?? []
  const resolvedInvoiceUpdates = invoiceUpdates ?? invoiceUpdatesQuery.data ?? []

  const { current, steps } = useMemo(
    () =>
      buildJobLifecycleSteps({
        jobs,
        jobUpdates: resolvedJobUpdates,
        invoice,
        invoiceUpdates: resolvedInvoiceUpdates,
        timeZone,
      }),
    [jobs, resolvedJobUpdates, invoice, resolvedInvoiceUpdates, timeZone],
  )

  return (
    <Card size="small" style={{ marginBottom: 16, ...style }} aria-label="Status progress">
      <Steps
        size="small"
        current={current}
        items={steps.map((step) => ({
          key: step.key,
          title: step.title,
          status: step.status,
          description: step.dateText,
        }))}
      />
    </Card>
  )
}
```

2. Create `src/shared/status-stepper/StatusStepper.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
import {
  BOOKED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'
import { StatusStepper } from '@/shared/status-stepper/StatusStepper'

const useJobUpdatesMock = vi.fn()
const useInvoicesUpdatesMock = vi.fn()

vi.mock('@/shared/status-stepper/useCleaningJobUpdates', () => ({
  useCleaningJobUpdates: (...args: unknown[]) => useJobUpdatesMock(...args) as unknown,
}))
vi.mock('@/shared/status-stepper/useInvoicesUpdates', () => ({
  useInvoicesUpdates: (...args: unknown[]) => useInvoicesUpdatesMock(...args) as unknown,
}))

describe('StatusStepper', () => {
  beforeEach(() => {
    useJobUpdatesMock.mockReset().mockReturnValue({ data: [], isLoading: false })
    useInvoicesUpdatesMock.mockReset().mockReturnValue({ data: [], isLoading: false })
  })

  it('renders all 6 base steps plus Partially Paid and their transition dates', () => {
    useJobUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'u1',
          cleaning_job_id: 'j1',
          old_status_id: null,
          new_status_id: BOOKED_CLEANING_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-01T16:00:00Z',
        },
        {
          id: 'u2',
          cleaning_job_id: 'j1',
          old_status_id: BOOKED_CLEANING_STATUS_ID,
          new_status_id: CONFIRMED_CLEANING_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-02T16:00:00Z',
        },
        {
          id: 'u3',
          cleaning_job_id: 'j1',
          old_status_id: CONFIRMED_CLEANING_STATUS_ID,
          new_status_id: IN_PROGRESS_CLEANING_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-03T16:00:00Z',
        },
        {
          id: 'u4',
          cleaning_job_id: 'j1',
          old_status_id: IN_PROGRESS_CLEANING_STATUS_ID,
          new_status_id: DONE_CLEANING_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-04T16:00:00Z',
        },
      ],
      isLoading: false,
    })
    useInvoicesUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'iu1',
          invoice_id: 'i1',
          old_status_id: null,
          new_status_id: SENT_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-05T16:00:00Z',
        },
        {
          id: 'iu2',
          invoice_id: 'i1',
          old_status_id: SENT_STATUS_ID,
          new_status_id: PARTIALLY_PAID_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-06T16:00:00Z',
        },
        {
          id: 'iu3',
          invoice_id: 'i1',
          old_status_id: PARTIALLY_PAID_STATUS_ID,
          new_status_id: PAID_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-08T16:00:00Z',
        },
      ],
      isLoading: false,
    })

    render(
      <StatusStepper
        jobs={[{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }]}
        invoice={{ id: 'i1', status_id: PAID_STATUS_ID, paid_on: '2026-12-08' }}
        timeZone="UTC"
      />,
    )

    for (const label of [
      'Booked',
      'Confirmed',
      'In Progress',
      'Done',
      'Awaiting Payment',
      'Partially Paid',
      'Fully Paid',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    for (const dateText of [
      'Dec 1, 2026',
      'Dec 2, 2026',
      'Dec 3, 2026',
      'Dec 4, 2026',
      'Dec 5, 2026',
      'Dec 6, 2026',
      'Dec 8, 2026',
    ]) {
      expect(screen.getByText(dateText)).toBeInTheDocument()
    }
    expect(useJobUpdatesMock).toHaveBeenCalledWith(['j1'], { enabled: true })
    expect(useInvoicesUpdatesMock).toHaveBeenCalledWith(['i1'], { enabled: true })
  })

  it('uses explicit update props without fetching when provided', () => {
    render(
      <StatusStepper
        jobs={[{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }]}
        invoice={{ id: 'i1', status_id: PARTIALLY_PAID_STATUS_ID }}
        jobUpdates={[
          {
            id: 'u1',
            cleaning_job_id: 'j1',
            old_status_id: null,
            new_status_id: BOOKED_CLEANING_STATUS_ID,
            changed_by: null,
            created_at: '2026-12-01T16:00:00Z',
          },
        ]}
        invoiceUpdates={[
          {
            id: 'iu1',
            invoice_id: 'i1',
            old_status_id: null,
            new_status_id: SENT_STATUS_ID,
            changed_by: null,
            created_at: '2026-12-10T16:00:00Z',
          },
          {
            id: 'iu2',
            invoice_id: 'i1',
            old_status_id: SENT_STATUS_ID,
            new_status_id: PARTIALLY_PAID_STATUS_ID,
            changed_by: null,
            created_at: '2026-12-12T16:00:00Z',
          },
        ]}
        timeZone="UTC"
      />,
    )

    expect(useJobUpdatesMock).toHaveBeenCalledWith(['j1'], { enabled: false })
    expect(useInvoicesUpdatesMock).toHaveBeenCalledWith(['i1'], { enabled: false })
    expect(screen.getByText('Partially Paid')).toBeInTheDocument()
    expect(screen.getByText('Dec 1, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 10, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 12, 2026')).toBeInTheDocument()
  })
})
```

**Gate:** `pnpm typecheck && pnpm lint && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/status-stepper/`
**Expect:** Typecheck, lint, and all tests in `src/shared/status-stepper/` pass with exit code 0.

---

### Phase 4: Integrate `StatusStepper` into View Cleaning Job & View Invoice, update tests & docs

#### Step 12. Update `src/features/invoices/api/fetchInvoice.ts` and `InvoiceDetail` test fixtures

1. Edit `src/features/invoices/api/fetchInvoice.ts`:
   - Find (anchor line `'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, schedule, description, rate, clients(name)))'`):

```ts
  'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, schedule, description, rate, clients(name)))'

export interface InvoiceLinkedCleaningJob {
  cleaning_job_id: string
  cleaning_jobs: {
    id: string
    schedule: string
    description: string
    rate: number
    clients: { name: string } | null
  } | null
}
```

   - Replace with:

```ts
  'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, cleaning_status_id, created_at, schedule, description, rate, clients(name)))'

export interface InvoiceLinkedCleaningJob {
  cleaning_job_id: string
  cleaning_jobs: {
    id: string
    cleaning_status_id: string
    created_at: string
    schedule: string
    description: string
    rate: number
    clients: { name: string } | null
  } | null
}
```

2. Edit `src/features/invoices/api/fetchInvoice.test.ts`:
   - Find (anchor line `'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, schedule, description, rate, clients(name)))',`):

```ts
        'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, schedule, description, rate, clients(name)))',
```

   - Replace with:

```ts
        'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, cleaning_status_id, created_at, schedule, description, rate, clients(name)))',
```

3. Edit `src/features/invoices/pages/InvoiceEdit.test.tsx`:
   - Find (anchor line `        id: 'j1',` in `InvoiceEdit.test.tsx`):

```ts
      cleaning_jobs: {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
```

   - Replace with:

```ts
      cleaning_jobs: {
        id: 'j1',
        cleaning_status_id: '10000000-0000-0000-0000-000000000004',
        created_at: '2026-11-24T09:00:00+00:00',
        schedule: '2026-12-01T09:00:00+00:00',
```

4. Edit `src/features/invoices/utils/invoiceToFormValues.test.ts`:
   - Find (anchor line `        id: 'j1',` in `invoiceToFormValues.test.ts`):

```ts
      cleaning_jobs: {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
```

   - Replace with:

```ts
      cleaning_jobs: {
        id: 'j1',
        cleaning_status_id: '10000000-0000-0000-0000-000000000004',
        created_at: '2026-11-24T09:00:00+00:00',
        schedule: '2026-12-01T09:00:00+00:00',
```

#### Step 13. Display `StatusStepper` at the top of `CleaningJobShow.tsx` and update `CleaningJobShow.test.tsx`

1. Edit `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`:
   - Find (anchor line `import { supabase } from '@/shared/supabase'`):

```tsx
import { supabase } from '@/shared/supabase'
import { formatSchedule } from '@/shared/time-zone/timeZone'
```

   - Replace with:

```tsx
import { pickActiveInvoice } from '@/shared/status-stepper/lifecycleStatus'
import { StatusStepper } from '@/shared/status-stepper/StatusStepper'
import { supabase } from '@/shared/supabase'
import { formatSchedule } from '@/shared/time-zone/timeZone'
```

   - Find (anchor line `  const visibleInvoices = id ? linkedInvoices : []`):

```tsx
  const visibleInvoices = id ? linkedInvoices : []
  const lockedInvoice = visibleInvoices.find((inv) => inv.status_id !== DRAFT_STATUS_ID)
```

   - Replace with:

```tsx
  const visibleInvoices = id ? linkedInvoices : []
  const activeInvoice = pickActiveInvoice(visibleInvoices)
  const lockedInvoice = visibleInvoices.find((inv) => inv.status_id !== DRAFT_STATUS_ID)
```

   - Find (anchor line `      {(() => {` in `CleaningJobShow.tsx`):

```tsx
      }
    >
      {(() => {
```

   - Replace with:

```tsx
      }
    >
      {job ? (
        <StatusStepper
          jobs={[
            {
              id: job.id,
              cleaning_status_id: job.cleaning_status_id,
              status_name: job.cleaning_statuses?.name,
              created_at: job.created_at,
            },
          ]}
          invoice={activeInvoice}
          timeZone={timeZone}
          style={{ maxWidth: 1400 }}
        />
      ) : null}
      {(() => {
```

2. Edit `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`:
   - Find (anchor line `vi.mock('@/shared/time-zone/usePreferredTimeZone'`):

```tsx
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
```

   - Replace with:

```tsx
const useCleaningJobUpdatesMock = vi.fn()
const useInvoicesUpdatesMock = vi.fn()

vi.mock('@/shared/status-stepper/useCleaningJobUpdates', () => ({
  useCleaningJobUpdates: (...args: unknown[]) => useCleaningJobUpdatesMock(...args) as unknown,
}))
vi.mock('@/shared/status-stepper/useInvoicesUpdates', () => ({
  useInvoicesUpdates: (...args: unknown[]) => useInvoicesUpdatesMock(...args) as unknown,
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
```

   - Find (anchor line `    cleaning_statuses: { name: 'Booked', color_motif: 'blue' },`):

```tsx
    cleaning_statuses: { name: 'Booked', color_motif: 'blue' },
```

   - Replace with:

```tsx
    cleaning_status_id: '10000000-0000-0000-0000-000000000001',
    created_at: '2026-11-24T09:00:00+00:00',
    cleaning_statuses: { name: 'Booked', color_motif: 'blue' },
```

   - Find (anchor line `  fetchInvoicesForCleaningJobs.mockResolvedValue([])`):

```tsx
  fetchInvoicesForCleaningJobs.mockResolvedValue([])
  useOneMock.mockReturnValue({
```

   - Replace with:

```tsx
  fetchInvoicesForCleaningJobs.mockResolvedValue([])
  useCleaningJobUpdatesMock.mockReset().mockReturnValue({
    data: [
      {
        id: 'u1',
        cleaning_job_id: JOB_ID,
        old_status_id: null,
        new_status_id: '10000000-0000-0000-0000-000000000001',
        changed_by: null,
        created_at: '2026-11-24T09:00:00+00:00',
      },
    ],
    isLoading: false,
  })
  useInvoicesUpdatesMock.mockReset().mockReturnValue({ data: [], isLoading: false })
  useOneMock.mockReturnValue({
```

   - Find (anchor line `    expect(screen.getByText('Booked')).toBeInTheDocument()`):

```tsx
    expect(screen.getByText('Xavier Ashby')).toBeInTheDocument()
    expect(screen.getByText('Booked')).toBeInTheDocument()
    expect(screen.getByText('$75.50')).toBeInTheDocument()
```

   - Replace with:

```tsx
    expect(screen.getByText('Xavier Ashby')).toBeInTheDocument()
    expect(valueOf('Status')).toHaveTextContent('Booked')
    expect(screen.getByText('$75.50')).toBeInTheDocument()
    expect(screen.getByText('Awaiting Payment')).toBeInTheDocument()
    expect(screen.getByText('Fully Paid')).toBeInTheDocument()
    expect(screen.getByText('Nov 24, 2026')).toBeInTheDocument()
```

   - Find (anchor line `    expect(screen.queryByTestId('edit-job-recurring-modal')).not.toBeInTheDocument()`):

```tsx
    expect(screen.queryByTestId('edit-job-recurring-modal')).not.toBeInTheDocument()
  })
})
```

   - Replace with:

```tsx
    expect(screen.queryByTestId('edit-job-recurring-modal')).not.toBeInTheDocument()
  })

  it('shows Awaiting Payment, Partially Paid, and Fully Paid dates on the stepper', async () => {
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        cleaning_status_id: '10000000-0000-0000-0000-000000000004',
        cleaning_statuses: { name: 'Done', color_motif: 'green' },
      },
      query: { isLoading: false },
    })
    fetchInvoicesForCleaningJobs.mockResolvedValue([
      {
        id: 'inv-1',
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Xavier Ashby',
        bill_to_kind: 'client',
        issued_by_name: 'The Tidy Team',
        total: 75.5,
        status_id: '20000000-0000-0000-0000-000000000003',
        status_name: 'Paid',
        cleaning_job_ids: [JOB_ID],
        total_job_count: 1,
        paid_amount: 75.5,
      },
    ])
    useInvoicesUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'iu1',
          invoice_id: 'inv-1',
          old_status_id: '20000000-0000-0000-0000-000000000001',
          new_status_id: '20000000-0000-0000-0000-000000000002',
          changed_by: null,
          created_at: '2026-12-02T12:00:00+00:00',
        },
        {
          id: 'iu2',
          invoice_id: 'inv-1',
          old_status_id: '20000000-0000-0000-0000-000000000002',
          new_status_id: '20000000-0000-0000-0000-000000000005',
          changed_by: null,
          created_at: '2026-12-04T12:00:00+00:00',
        },
        {
          id: 'iu3',
          invoice_id: 'inv-1',
          old_status_id: '20000000-0000-0000-0000-000000000005',
          new_status_id: '20000000-0000-0000-0000-000000000003',
          changed_by: null,
          created_at: '2026-12-08T12:00:00+00:00',
        },
      ],
      isLoading: false,
    })

    renderShow()

    await waitFor(() => {
      expect(screen.getByText('Partially Paid')).toBeInTheDocument()
      expect(screen.getByText('Dec 2, 2026')).toBeInTheDocument()
      expect(screen.getByText('Dec 4, 2026')).toBeInTheDocument()
      expect(screen.getByText('Dec 8, 2026')).toBeInTheDocument()
    })
  })
})
```

#### Step 14. Display `StatusStepper` at the top of `InvoiceShow.tsx` and update `InvoiceShow.test.tsx`

1. Edit `src/features/invoices/pages/InvoiceShow.tsx`:
   - Find (anchor line `import { formatSchedule } from '@/shared/time-zone/timeZone'`):

```tsx
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```

   - Replace with:

```tsx
import { StatusStepper } from '@/shared/status-stepper/StatusStepper'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```

   - Find (anchor line `      <Row gutter={[24, 24]}>` in `InvoiceShow.tsx`):

```tsx
    >
      <Row gutter={[24, 24]}>
```

   - Replace with:

```tsx
    >
      {invoice ? (
        <StatusStepper
          jobs={invoice.invoice_cleaning_jobs.flatMap((link) =>
            link.cleaning_jobs
              ? [
                  {
                    id: link.cleaning_jobs.id,
                    cleaning_status_id: link.cleaning_jobs.cleaning_status_id,
                    created_at: link.cleaning_jobs.created_at,
                  },
                ]
              : [],
          )}
          invoice={{
            id: invoice.id,
            status_id: invoice.invoice_status_id,
            paid_on: invoice.paid_on,
            paid_amount: invoice.paid_amount,
            total: invoice.total,
            invoice_date: invoice.invoice_date,
          }}
          timeZone={timeZone}
        />
      ) : null}
      <Row gutter={[24, 24]}>
```

2. Edit `src/features/invoices/pages/InvoiceShow.test.tsx`:
   - Find (anchor line `vi.mock('@/shared/time-zone/usePreferredTimeZone'`):

```tsx
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
```

   - Replace with:

```tsx
const useCleaningJobUpdatesMock = vi.fn()
const useInvoicesUpdatesMock = vi.fn()

vi.mock('@/shared/status-stepper/useCleaningJobUpdates', () => ({
  useCleaningJobUpdates: (...args: unknown[]) => useCleaningJobUpdatesMock(...args) as unknown,
}))
vi.mock('@/shared/status-stepper/useInvoicesUpdates', () => ({
  useInvoicesUpdates: (...args: unknown[]) => useInvoicesUpdatesMock(...args) as unknown,
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
```

   - Find (anchor line `  useInvoice.mockReturnValue({ data: SENT, isLoading: false, error: null })`):

```tsx
beforeEach(() => {
  useInvoice.mockReturnValue({ data: SENT, isLoading: false, error: null })
```

   - Replace with:

```tsx
beforeEach(() => {
  useCleaningJobUpdatesMock.mockReset().mockReturnValue({ data: [], isLoading: false })
  useInvoicesUpdatesMock.mockReset().mockReturnValue({ data: [], isLoading: false })
  useInvoice.mockReturnValue({ data: SENT, isLoading: false, error: null })
```

   - Find (anchor line `              id: 'j1',` in `InvoiceShow.test.tsx`):

```ts
            cleaning_jobs: {
              id: 'j1',
              schedule: '2026-12-01T09:00:00+00:00',
```

   - Replace with:

```ts
            cleaning_jobs: {
              id: 'j1',
              cleaning_status_id: '10000000-0000-0000-0000-000000000004',
              created_at: '2026-11-24T09:00:00+00:00',
              schedule: '2026-12-01T09:00:00+00:00',
```

   - Find (anchor line `  it('says when the invoice does not exist', () => {` through the end of `InvoiceShow.test.tsx`):

```tsx
  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/show/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })
})
```

   - Replace with:

```tsx
  it('renders the lifecycle stepper at the top with job, Partially Paid, and Paid dates', () => {
    useCleaningJobUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'u1',
          cleaning_job_id: 'j1',
          old_status_id: null,
          new_status_id: '10000000-0000-0000-0000-000000000001',
          changed_by: null,
          created_at: '2026-11-24T09:00:00+00:00',
        },
        {
          id: 'u2',
          cleaning_job_id: 'j1',
          old_status_id: '10000000-0000-0000-0000-000000000003',
          new_status_id: '10000000-0000-0000-0000-000000000004',
          changed_by: null,
          created_at: '2026-12-01T14:00:00+00:00',
        },
      ],
      isLoading: false,
    })
    useInvoicesUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'iu1',
          invoice_id: 'i1',
          old_status_id: '20000000-0000-0000-0000-000000000001',
          new_status_id: SENT_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-02T12:00:00+00:00',
        },
        {
          id: 'iu2',
          invoice_id: 'i1',
          old_status_id: SENT_STATUS_ID,
          new_status_id: '20000000-0000-0000-0000-000000000005',
          changed_by: null,
          created_at: '2026-12-04T12:00:00+00:00',
        },
        {
          id: 'iu3',
          invoice_id: 'i1',
          old_status_id: '20000000-0000-0000-0000-000000000005',
          new_status_id: PAID_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-08T12:00:00+00:00',
        },
      ],
      isLoading: false,
    })
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        invoice_status_id: PAID_STATUS_ID,
        paid_on: '2026-12-08',
        paid_amount: 210,
        invoice_cleaning_jobs: [
          {
            cleaning_job_id: 'j1',
            cleaning_jobs: {
              id: 'j1',
              cleaning_status_id: '10000000-0000-0000-0000-000000000004',
              created_at: '2026-11-24T09:00:00+00:00',
              schedule: '2026-12-01T09:00:00+00:00',
              description: 'Deep clean',
              rate: 200,
              clients: { name: 'Ellen Park' },
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    })

    renderAt('/invoices/show/i1')

    expect(screen.getByText('Booked')).toBeInTheDocument()
    expect(screen.getByText('Awaiting Payment')).toBeInTheDocument()
    expect(screen.getByText('Partially Paid')).toBeInTheDocument()
    expect(screen.getByText('Fully Paid')).toBeInTheDocument()
    expect(screen.getByText('Nov 24, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 2, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 4, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 8, 2026')).toBeInTheDocument()
  })

  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/show/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })
})
```

#### Step 15. Update `e2e/invoices.spec.ts` and `e2e/cleaning-jobs.spec.ts`

1. Edit `e2e/invoices.spec.ts`:
   - Find (anchor line `  await expect(page.getByText('50% Downpayment')).toBeVisible()`):

```ts
  await expect(page.getByText('50% Downpayment')).toBeVisible()
  await expect(page.getByText('DEP-E2E')).toBeVisible()
  await expect(page.getByText('Deposit via e-transfer')).toBeVisible()

  // 2. Settle remaining balance via Mark as fully paid.
  await page.getByRole('button', { name: 'Mark paid' }).click()
  await page.getByRole('dialog').getByLabel('Reference').fill('BAL-E2E')
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as fully paid' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await expect(page.getByText('Fully Paid')).toBeVisible()
  await expect(page.getByText('BAL-E2E')).toBeVisible()
```

   - Replace with:

```ts
  await expect(page.getByText('50% Downpayment')).toBeVisible()
  await expect(page.locator('.ant-tag', { hasText: 'Partially Paid' })).toBeVisible()
  await expect(page.locator('.ant-steps-item-title', { hasText: 'Partially Paid' })).toBeVisible()
  await expect(page.getByText('DEP-E2E')).toBeVisible()
  await expect(page.getByText('Deposit via e-transfer')).toBeVisible()

  // 2. Settle remaining balance via Mark as fully paid.
  await page.getByRole('button', { name: 'Mark paid' }).click()
  await page.getByRole('dialog').getByLabel('Reference').fill('BAL-E2E')
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as fully paid' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await expect(page.locator('.ant-tag', { hasText: 'Fully Paid' })).toBeVisible()
  await expect(page.locator('.ant-steps-item-title', { hasText: 'Fully Paid' })).toBeVisible()
  await expect(page.getByText('BAL-E2E')).toBeVisible()
```

2. Edit `e2e/cleaning-jobs.spec.ts`:
   - Find (anchor line `    await expect(dataRows(page).first().getByText('Awaiting Payment')).toBeVisible()`):

```ts
    await expect(dataRows(page).first().getByText('Awaiting Payment')).toBeVisible()
  })
```

   - Replace with:

```ts
    await expect(dataRows(page).first().getByText('Awaiting Payment')).toBeVisible()
  })

  test('shows the lifecycle stepper on View Cleaning Job', async ({ page }) => {
    await page.goto('/cleaning-jobs/show/e3000000-0000-0000-0000-000000000007')
    for (const label of [
      'Booked',
      'Confirmed',
      'In Progress',
      'Done',
      'Awaiting Payment',
      'Fully Paid',
    ]) {
      await expect(page.locator('.ant-steps-item-title', { hasText: label })).toBeVisible()
    }
  })
```

#### Step 16. Document the architecture change and link it in `AGENTS.md`

1. Create `docs/architecture/0027-Cleaning-Job-And-Invoice-Status-Updates.md` with exactly this content:

```markdown
# 0027 Status updates (`cleaning_job_updates`, `invoices_updates`), `Partially Paid` status, and lifecycle stepper

- Ticket: T3C-B120 (backend), T3C-F121 (frontend)
- Plan: `.agents/plans/T3C-B120-F121-Cleaning-Job-Status-History-Stepper.md`
- Date: 2026-12-26
- Status: implemented
- Builds on: [0003 Cleaning job data model](0003-Cleaning-Job-Data-Model.md), [0022 Invoices](0022-Invoices.md), [0026 Invoice payments](0026-Invoice-Payments.md)

## Decision

- **`cleaning_job_updates` (`0099`):** Repurposed from unused freeform `description` notes to trigger-maintained cleaning job status history (`id`, `cleaning_job_id`, `old_status_id`, `new_status_id`, `changed_by`, `created_at`). `cleaning_jobs_record_initial_status` and `cleaning_jobs_record_status_change` call `record_cleaning_job_status_change()` (`SECURITY DEFINER`) while direct client writes are revoked.
- **`invoices_updates` & `Partially Paid` (`0100`):** Added `'Partially Paid'` (`20000000-0000-0000-0000-000000000005`) to `public.invoice_statuses` and created trigger-maintained `public.invoices_updates` (`id`, `invoice_id`, `old_status_id`, `new_status_id`, `changed_by`, `created_at`). `payments_sync_invoice_paid_amount` transitions `Sent -> Partially Paid` on partial payment, returns `Partially Paid -> Sent` when all partial payments are deleted, and transitions to `Paid` when cumulative payments reach `total`.
- **Shared `StatusStepper` (`src/shared/status-stepper/`):** Visualizes `Booked`, `Confirmed`, `In Progress`, `Done`, `Awaiting Payment`, optional `Partially Paid` (when active or reached prior to `Paid`), and `Fully Paid` with transition dates at the top of `CleaningJobShow` and `InvoiceShow`.
```

2. Edit `AGENTS.md`:
   - Find (anchor line `- Cleaning jobs: [0003 Data model]`):

```markdown
- Cleaning jobs: [0003 Data model](docs/architecture/0003-Cleaning-Job-Data-Model.md), [0004 List function and hooks](docs/architecture/0004-Cleaning-Jobs-List-Function.md), [0005 Preferred time zone](docs/architecture/0005-Preferred-Time-Zone.md), [0011 Create cleaning job function](docs/architecture/0011-Create-Cleaning-Job-Function.md). Saving an edit: `update_cleaning_job` in `supabase/migrations/0050_update_cleaning_job.sql`.
```

   - Replace with:

```markdown
- Cleaning jobs: [0003 Data model](docs/architecture/0003-Cleaning-Job-Data-Model.md), [0004 List function and hooks](docs/architecture/0004-Cleaning-Jobs-List-Function.md), [0005 Preferred time zone](docs/architecture/0005-Preferred-Time-Zone.md), [0011 Create cleaning job function](docs/architecture/0011-Create-Cleaning-Job-Function.md), [0027 Status updates and lifecycle stepper](docs/architecture/0027-Cleaning-Job-And-Invoice-Status-Updates.md). Saving an edit: `update_cleaning_job` in `supabase/migrations/0050_update_cleaning_job.sql`.
```

#### Step 17. Full verification gate

Run Prettier check on touched files (run `pnpm exec prettier --write` on touched files only if `format:check` flags any line wrapping), offline Vitest check, and the full gate:

```bash
pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm test:all
```

**Gate:** `pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm test:all`
**Expect:** `format:check`, offline Vitest run, `lint`, `typecheck`, `vitest`, `test:db`, `test:fn`, and `test:e2e` all pass with exit code 0. On any mismatch, **stop and report**.

---

## Rollback

- **Database:** On a persistent environment, drop `invoices_updates` triggers/table, restore `0096`/`0097` invoice & payment functions, remove `'20000000-0000-0000-0000-000000000005'` from `invoice_statuses`, drop `cleaning_job_updates` triggers/table changes (restoring `0023` schema). Locally, switch to `main` and run `pnpm db:reset`.
- **Frontend / E2E / Docs:** `git switch main` (or revert commits on the feature branch).

---

## Conventional commits

- **Branch:** `feat/T3C-B120-F121-Status-History-Stepper`
- **PR title:** `feat(web,db): track status updates, Partially Paid, and stepper`

Ordered commit list (stage explicit paths only, never `git add -A`):

1. `feat(db): track cleaning_job_updates, invoices_updates, and Partially Paid`
   - Files: `supabase/migrations/0099_cleaning_job_updates_status_tracking.sql`, `supabase/migrations/0100_invoices_updates_and_partially_paid.sql`, `src/types/database.types.ts`
   - Footer: `Refs: T3C-B120, T3C-F121` + `Co-Authored-By: <model> <noreply@...>`
2. `chore(db): seed Partially Paid status and status update timelines`
   - Files: `supabase/seeds/20_invoice_statuses.sql`, `supabase/seeds/27_cleaning_job_updates.sql`, `supabase/seeds/28_invoices_updates.sql`, `supabase/config.jsonc`
   - Footer: `Refs: T3C-B120, T3C-F121` + `Co-Authored-By: <model> <noreply@...>`
3. `test(db): test cleaning_job_updates, invoices_updates, and Partially Paid`
   - Files: `supabase/tests/database/cleaning_job_updates.test.sql`, `supabase/tests/database/invoice_statuses.test.sql`, `supabase/tests/database/payments.test.sql`, `supabase/tests/database/invoices_updates.test.sql`
   - Footer: `Refs: T3C-B120, T3C-F121` + `Co-Authored-By: <model> <noreply@...>`
4. `feat(web): support Partially Paid invoice status across invoice UI`
   - Files: `src/shared/invoice-check/invoiceStatus.ts`, `src/shared/invoice-check/ExistingInvoicesNotice.tsx`, `src/features/invoices/utils/invoiceStatus.ts`, `src/features/invoices/components/InvoiceActions.tsx`, `src/features/invoices/components/MarkPaidModal.tsx`, `src/features/invoices/components/InvoicePaymentsSection.tsx`, `src/features/invoices/pages/InvoiceList.tsx`
   - Footer: `Refs: T3C-B120, T3C-F121` + `Co-Authored-By: <model> <noreply@...>`
5. `test(web): update invoice status and payment tests for Partially Paid`
   - Files: `src/features/invoices/utils/invoiceStatus.test.ts`, `src/features/invoices/components/InvoiceActions.test.tsx`, `src/features/invoices/components/MarkPaidModal.test.tsx`, `src/features/invoices/components/InvoicePaymentsSection.test.tsx`, `src/features/invoices/pages/InvoiceList.test.tsx`
   - Footer: `Refs: T3C-B120, T3C-F121` + `Co-Authored-By: <model> <noreply@...>`
6. `feat(web): add reusable lifecycle StatusStepper using update tables`
   - Files: `src/shared/status-stepper/lifecycleStatus.ts`, `src/shared/status-stepper/fetchCleaningJobUpdates.ts`, `src/shared/status-stepper/fetchInvoicesUpdates.ts`, `src/shared/status-stepper/useCleaningJobUpdates.ts`, `src/shared/status-stepper/useInvoicesUpdates.ts`, `src/shared/status-stepper/StatusStepper.tsx`
   - Footer: `Refs: T3C-F121` + `Co-Authored-By: <model> <noreply@...>`
7. `test(web): add unit tests for StatusStepper and update fetchers`
   - Files: `src/shared/status-stepper/lifecycleStatus.test.ts`, `src/shared/status-stepper/fetchCleaningJobUpdates.test.ts`, `src/shared/status-stepper/fetchInvoicesUpdates.test.ts`, `src/shared/status-stepper/useCleaningJobUpdates.test.tsx`, `src/shared/status-stepper/useInvoicesUpdates.test.tsx`, `src/shared/status-stepper/StatusStepper.test.tsx`
   - Footer: `Refs: T3C-F121` + `Co-Authored-By: <model> <noreply@...>`
8. `feat(web): show StatusStepper on CleaningJobShow and InvoiceShow`
   - Files: `src/features/invoices/api/fetchInvoice.ts`, `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`, `src/features/invoices/pages/InvoiceShow.tsx`
   - Footer: `Refs: T3C-F121` + `Co-Authored-By: <model> <noreply@...>`
9. `test(web,e2e): verify StatusStepper and Partially Paid on show pages`
   - Files: `src/features/invoices/api/fetchInvoice.test.ts`, `src/features/invoices/pages/InvoiceEdit.test.tsx`, `src/features/invoices/utils/invoiceToFormValues.test.ts`, `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`, `src/features/invoices/pages/InvoiceShow.test.tsx`, `e2e/cleaning-jobs.spec.ts`, `e2e/invoices.spec.ts`
   - Footer: `Refs: T3C-F121` + `Co-Authored-By: <model> <noreply@...>`
10. `docs(agents): document status updates, Partially Paid, and stepper`
    - Files: `docs/architecture/0027-Cleaning-Job-And-Invoice-Status-Updates.md`, `AGENTS.md`
    - Footer: `Refs: T3C-B120, T3C-F121` + `Co-Authored-By: <model> <noreply@...>`
