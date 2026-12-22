# T3C-F80 Multiple Cleaning Jobs Invoice: existing-invoice check, join table, bulk invoicing, and job links

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every new file below is given in full and every edit as an exact find and replace: copy them byte for byte.

## User story

As operations, I want to expose a checkbox on each cleaning job and allow me to generate an invoice for multiple cleaning jobs.

1. As an Admin, when I click **Create invoice** in the rightmost Actions column of a Done cleaning job, on a Cleaning Job Show page, on a bulk selection of Done cleaning jobs in Cleaning Jobs, or on a client row in Clients (for their Done jobs), I want the app to check whether an active (non-Void) invoice already exists for any of those job(s):
   - if none exists, open Create invoice prefilled (for a single invoice covering all checked jobs);
   - if all matching existing invoices are **Draft**, display a modal listing them that warns the user that continuing creates **one single invoice** for the selected cleaning job(s) and **discards the existing draft invoice(s)** once saved;
   - if any matching existing invoice is already **Sent** (or **Paid**), display the modal listing them and clearly communicate that a new invoice **cannot be created** unless the user removes the already-invoiced cleaning job(s) from the selection (or voids the existing invoice first).
2. As an Admin or User, I want invoices to record their linked cleaning jobs in `invoice_cleaning_jobs`, display them as links on `InvoiceShow`, and allow adding or removing linked cleaning jobs on `InvoiceEdit` / `InvoiceForm`.

## Why

1. `invoices.cleaning_job_id` (made nullable in `0078_invoices_billing.sql`) only supported one job and was never populated by `save_invoice` or `InvoiceCreate`, preventing duplicate-invoice checks and multi-job invoicing.
2. Replacing `invoices.cleaning_job_id` with an `invoice_cleaning_jobs` join table, updating `save_invoice` (`p_cleaning_job_ids`) and adding `get_invoices_for_cleaning_jobs(uuid[], boolean)` lets the shared checker (`src/shared/invoice-check/`) support 1 or N cleaning jobs across `CleaningJobList` (row + multi-select bulk action), `CleaningJobShow`, and `ClientList`.
3. Displaying linked jobs on `InvoiceShow` and making `cleaning_job_ids` editable on `InvoiceEdit` / `InvoiceForm` completes the round-trip between cleaning jobs and invoices.

## Facts (verified 2026-12-16)

1. Branch `feat/T3C-B73-F74-F75-F76-F77-F78-F79-Invoices`, HEAD `583f522`. Latest migration is `supabase/migrations/0078_invoices_billing.sql` (`cleaning_job_id` made nullable at lines 19-20; `invoices_check_links` checks `new.cleaning_job_id` at lines 87-96; `save_invoice` takes 11 args ending with `p_terms_and_conditions text default null` at lines 359-371). `supabase/migrations/0056_invoices.sql:136` creates `invoices_cleaning_job_id_idx`.
2. `supabase/seeds/04_cleaning_statuses.sql:9` seeds Done with fixed id `'10000000-0000-0000-0000-000000000004'`.
3. `supabase/functions/render-invoice/index.ts:146-156` selects `'*, invoice_lines(*), invoice_templates(template)'` from `invoices` and passes `inv.cleaning_job_id` to `loadBillTo(...)`.
4. `supabase/tests/database/invoices.test.sql:5` is `select plan(90);` and lines 488-493 test `insert into public.invoices (cleaning_job_id, ...)` against `invoices_check_links`. `supabase/tests/database/rbac.test.sql:61-69` fails if any `public` table lacks `app_permissions` rows for all 3 roles.
5. `src/features/invoices/api/fetchInvoice.ts:9-23` defines `INVOICE_SELECT` and `InvoiceDetail`. `src/features/invoices/pages/InvoiceShow.test.tsx:69`, `src/features/invoices/pages/InvoiceEdit.test.tsx:47`, and `src/features/invoices/utils/invoiceToFormValues.test.ts:14` include `cleaning_job_id: null,` on their `InvoiceDetail` test fixtures.
6. `src/shared/url/urlParams.ts` exports `isUuid`, `readList`, and `writeList`.
7. `src/shared/invoice-prefill/invoicePrefill.ts` exports `InvoicePrefill`, `buildInvoicePrefillParams`, and `parseInvoicePrefill` (`issuer`, `client`, `description`, `amount`).
8. `src/features/invoices/utils/invoiceStatus.ts` exports `DRAFT_STATUS_ID`, `SENT_STATUS_ID`, `PAID_STATUS_ID`, `VOID_STATUS_ID`, `INVOICE_STATUSES`, `invoiceStatus`, `InvoiceStatus`, and `InvoiceRef`. `src/features/invoices/utils/invoiceFormat.ts` exports `formatCad`, `formatInvoiceDate`, `toIsoDate`, and `isAfterToday`.
9. `src/features/invoices/api/saveInvoice.ts` calls `client.rpc('save_invoice', args as unknown as SaveInvoiceArgs)`. `src/features/invoices/utils/invoiceForm.ts:30-58` and `:115-137` define `InvoiceFormValues`, `newInvoiceValues`, and `toSaveInput`. `src/features/invoices/utils/invoiceToFormValues.ts:6-25` maps `InvoiceDetail` to `InvoiceFormValues`. `src/features/invoices/components/InvoiceForm.tsx` renders the form (`saveInvoice` at line 220) and `src/features/invoices/pages/InvoiceCreate.tsx` reads `parseInvoicePrefill(params)`.
10. `src/features/invoices/pages/InvoiceShow.tsx` renders `<Descriptions bordered size="small" column={1}>` (lines 87-120); `InvoiceShow.test.tsx` does not mock `@/shared/time-zone/usePreferredTimeZone`.
11. `src/features/cleaning-jobs/utils/invoiceCreateUrl.ts:7-32` defines `FinishedJob` (without `'id'`) and `invoiceCreateUrl(job)`.
12. `src/features/cleaning-jobs/pages/CleaningJobList.tsx:9`, `:55`, `:91`, `:559-567`, `:581-594`, `:610-652` imports `useNavigate`, renders the rightmost **Create invoice** button for Done jobs, and renders `<Table<CleaningJobListRow> ...>` + modals. `e2e/cleaning-jobs.spec.ts:36` and `:84` run as `AUTH.user` (`canCreateInvoice` false) and read `td:nth-child(3)` for Status, so `rowSelection` must only render when `canCreateInvoice?.can === true`.
13. `src/features/cleaning-jobs/pages/CleaningJobShow.tsx:62-69` renders `<Show ... headerButtons={<EditButton ... />} />`; `SHOW_JOB_SELECT` (`src/features/cleaning-jobs/utils/showJobQuery.ts`) already loads `clients(name, company_id, companies(name))`, `cleaning_statuses(name, color_motif)`, and `cleaning_job_cleaning_types(...)`. `CleaningJobShow.test.tsx:9-16` mocks `Show` without rendering `headerButtons` and mocks `useCan` as `false`.
14. `src/features/clients/pages/ClientList.tsx:255-264` renders the Actions column with `EditButton` and `DeleteClientButton`. `ClientList.test.tsx:26-28` mocks `@refinedev/core` with `useList` only (no `useCan`). `e2e/clients.spec.ts:46` and `:88` select buttons by exact accessible names `'edit'` and `'delete'`.
15. `eslint.config.js` enforces `app -> features -> shared -> types`: features cannot import each other, and `src/shared/` cannot import a feature. `tsconfig.app.json` enables `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`, `verbatimModuleSyntax`, and `erasableSyntaxOnly`. `.prettierrc.json` uses `semi: false`, `singleQuote: true`, `trailingComma: 'all'`, `printWidth: 100`.
16. `AGENTS.md:79` lists `invoice-prefill/` under `src/shared/`. `docs/architecture/0022-Invoices.md:10`, `:16`, `:22`, and `:30` describe `invoices.cleaning_job_id` as optional and unused.

## Decisions already made (do not reopen)

- **Remove `invoices.cleaning_job_id` and replace with `public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)`** (many-to-many PK, indexed on `cleaning_job_id`, RLS + `app_permissions` matching `invoice_lines`, and a trigger blocking changes on non-Draft invoices).
- **Void invoices are excluded** from the existing-invoice check by default (`p_include_void boolean default false` on `get_invoices_for_cleaning_jobs`).
- **Modal behavior depends on the statuses of matching invoices:**
  - **Only Draft matches:** the modal warns that continuing creates **a single invoice** covering the selected cleaning job(s) and **discards (voids) the existing draft invoice(s)** when the new invoice is saved (`save_invoice` voids `p_replace_draft_invoice_ids` atomically in the same transaction, raising `40001` if any draft moved to Sent meanwhile).
  - **Any Sent or Paid match:** the modal blocks creation (no continue button) and tells the user an invoice cannot be created because an existing invoice has already been sent (or paid), so they must remove the already-invoiced cleaning job(s) (or void the existing invoice first).
- **Shared checker (`src/shared/invoice-check/`) supports 1 or N cleaning job IDs** (`fetchInvoicesForCleaningJobs`, `ExistingInvoicesModal` with optional `jobLabels` and `checkedJobCount`, and `useInvoiceCreationCheck`), reused across `CleaningJobList` (single row + multi-select bulk toolbar), `CleaningJobShow`, and `ClientList` (per-client Done-jobs invoicing).
- **Multi-select on `CleaningJobList` only mounts `rowSelection` when `canCreateInvoice?.can === true`** and **only allows cleaning jobs within the same company (`company_id`)** to be combined into a single invoice:
  - Only `Done` jobs are selectable. Once one or more jobs are selected (`selectedCompanyId`), checkboxes for jobs in any other company are disabled (`disabled: record.status_name !== DONE_STATUS_NAME || (selectedCompanyId !== undefined && record.company_id !== selectedCompanyId)`), and the bulk toolbar also checks `sameCompany`.
  - When all selected jobs share one `client_id`, Create invoice pre-fills `bill_to_kind: 'client'` (`clientId`) and `issuerId: company_id`.
  - When selected jobs belong to different clients within the same company: Create invoice pre-fills `bill_to_kind: 'company'` (`?billTo=company`). If that company is a subcontractor (`works_for_company_id` set), it also pre-fills `issuerId: works_for_company_id` and `billToCompanyId: company_id`; otherwise it pre-fills `issuerId: company_id` (with `lines` and `cleaning_job_ids`) so the user picks which company to bill.
- **`ClientList` offers a per-row Create invoice action** (when `canCreateInvoice?.can === true`) that fetches that client's Done cleaning jobs: if none exist, opens `/invoices/create?issuer=<company_id>&client=<client_id>`; if 1+ Done jobs exist, runs `useInvoiceCreationCheck` across all of them and pre-fills all lines + `jobs`.
- **`InvoiceForm` edits `cleaning_job_ids`** on both Create (prefilled from `?jobs=...`) and Edit (`invoiceToFormValues` loads `invoice_cleaning_jobs`); `InvoiceShow` lists linked cleaning jobs as links to `/cleaning-jobs/show/:id`.
- **`save_invoice` takes `p_cleaning_job_ids uuid[] default null`**: on create inserts links; on draft update replaces links when non-null (`[]` clears links) and leaves existing links untouched when `null`.
- **Tests must pass without `.env.local`** (`VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`).

### Open question (does not block)

- Whether `ClientList` should eventually offer a "Skip already-invoiced jobs" toggle inside `ExistingInvoicesModal`; right now when a Sent/Paid invoice matches, the user is told to remove the already-invoiced job(s) (or void the existing invoice first), and when only Drafts match, **Discard draft(s) & continue** opens Create invoice with all checked jobs and `replaceDrafts`.

## Out of scope

- Multi-select checkboxes across different clients on `ClientList` (an invoice can only bill one client).
- Adding new Playwright E2E tests (0012 lean suite).

---

## Steps

### Phase 1: Database migration, `render-invoice`, pgTAP tests, and generated types

#### Step 0. Baseline check

Run from the repo root:

```bash
git rev-parse --abbrev-ref HEAD
test -f supabase/migrations/0078_invoices_billing.sql && echo 0078-present
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaning-jobs/pages/CleaningJobList.test.tsx src/features/clients/pages/ClientList.test.tsx src/features/invoices/pages/InvoiceCreate.test.tsx
```

**Expect:** `feat/T3C-B73-F74-F75-F76-F77-F78-F79-Invoices` (or a feature branch created from it), `0078-present`, and Vitest exits 0 with all tests passing. **Otherwise stop and report.**

#### Step 1. Create `supabase/migrations/0079_invoice_cleaning_jobs.sql`

Create `supabase/migrations/0079_invoice_cleaning_jobs.sql` with exactly this content:

```sql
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
```

#### Step 2. Update `supabase/functions/render-invoice/index.ts`

Edit `supabase/functions/render-invoice/index.ts` (anchor: lines 146-157):

Find:
```ts
  const { data: inv, error } = await db
    .from('invoices')
    .select('*, invoice_lines(*), invoice_templates(template)')
    .eq('id', invoiceId)
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  if (!inv) throw new HttpError(404, 'invoice not found')

  const issuerId = inv.issued_by_company_id as string
  const issuerBilling = await billingDetails(db, issuerId)
  const billTo = await loadBillTo(db, inv.client_id, inv.bill_to_company_id, inv.cleaning_job_id)
```
Replace with:
```ts
  const { data: inv, error } = await db
    .from('invoices')
    .select('*, invoice_lines(*), invoice_templates(template), invoice_cleaning_jobs(cleaning_job_id)')
    .eq('id', invoiceId)
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  if (!inv) throw new HttpError(404, 'invoice not found')

  const issuerId = inv.issued_by_company_id as string
  const issuerBilling = await billingDetails(db, issuerId)
  const linkedJobs = inv.invoice_cleaning_jobs as Array<{ cleaning_job_id?: string }> | undefined
  const firstJobId = Array.isArray(linkedJobs) ? (linkedJobs[0]?.cleaning_job_id ?? null) : null
  const billTo = await loadBillTo(db, inv.client_id, inv.bill_to_company_id, firstJobId)
```

**Gate:**
```bash
pnpm test:fn
```
**Expect:** All Deno tests in `supabase/functions/` pass (exit 0).

#### Step 3. Update `supabase/tests/database/invoices.test.sql` and create `supabase/tests/database/invoice_cleaning_jobs.test.sql`

Edit `supabase/tests/database/invoices.test.sql` (anchors: line 5 and lines 488-493):

Find:
```sql
select plan(90);
```
Replace with:
```sql
select plan(89);
```

Find:
```sql
select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, issued_by_company_id, invoice_template_id, invoice_number) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-02')$$,
  '23514',
  null,
  'an invoice client must be the client of its cleaning job'
);
```
Replace with:
```sql
```

Create `supabase/tests/database/invoice_cleaning_jobs.test.sql` with exactly this content:

```sql
-- pgTAP: invoice_cleaning_jobs join table, save_invoice p_cleaning_job_ids and
-- get_invoices_for_cleaning_jobs (T3C-F80).
-- Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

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

insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'Test Co');
update public.company_billing_details set gst_percent = 5, invoice_email = 'billing@test.local'
 where company_id = 'c0000000-0000-0000-0000-000000000001';
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');
insert into public.property_types (id, name) values
  ('c5000000-0000-0000-0000-000000000001', 'House');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, est_hours, cleaners_needed, rate) values
  ('c3000000-0000-0000-0000-000000000001', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 100.00),
  ('c3000000-0000-0000-0000-000000000002', '2026-12-02 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 3, 1, 150.00),
  ('c3000000-0000-0000-0000-000000000003', '2026-12-03 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 4, 1, 200.00);
insert into public.invoice_templates (id, company_id, template, draft) values
  ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', false);

-- 1-5: schema, RLS, permissions, anon blocked.
select ok(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'invoices' and column_name = 'cleaning_job_id'
  ),
  'invoices no longer has a cleaning_job_id column'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoice_cleaning_jobs'::regclass),
  'invoice_cleaning_jobs has RLS enabled'
);
select is(
  (select count(*) from public.app_permissions where resource = 'invoice_cleaning_jobs'),
  3::bigint,
  'invoice_cleaning_jobs has an app_permissions row for each role'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.invoice_cleaning_jobs$$,
  '42501', null, 'anon is denied select on invoice_cleaning_jobs'
);
select throws_ok(
  $$select * from public.get_invoices_for_cleaning_jobs(array['c3000000-0000-0000-0000-000000000001']::uuid[])$$,
  '42501', null, 'anon is denied get_invoices_for_cleaning_jobs'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- 6-7: save_invoice with two cleaning jobs links both.
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-01', null, null,
      '[{"description": "Jobs 1 & 2", "quantity": 1, "unit_price": 250}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002']::uuid[]
    )$$,
  'save_invoice accepts p_cleaning_job_ids and links multiple jobs'
);
select is(
  (select count(*) from public.invoice_cleaning_jobs where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-01')),
  2::bigint,
  'both cleaning jobs are recorded in invoice_cleaning_jobs'
);

-- 8-9: updating a draft with p_cleaning_job_ids = null preserves existing links.
select lives_ok(
  $$select public.save_invoice(
      (select id from public.invoices where invoice_number = 'TC-20261201-01'),
      (select updated_at from public.invoices where invoice_number = 'TC-20261201-01'),
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-01', null, 'Updated note',
      '[{"description": "Jobs 1 & 2", "quantity": 1, "unit_price": 250}]'::jsonb
    )$$,
  'updating a draft without p_cleaning_job_ids succeeds'
);
select is(
  (select count(*) from public.invoice_cleaning_jobs where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-01')),
  2::bigint,
  'updating a draft with null p_cleaning_job_ids preserves linked cleaning jobs'
);

-- 10: updating a draft with explicit p_cleaning_job_ids replaces existing links.
select lives_ok(
  $$select public.save_invoice(
      (select id from public.invoices where invoice_number = 'TC-20261201-01'),
      (select updated_at from public.invoices where invoice_number = 'TC-20261201-01'),
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-01', null, 'Replaced jobs',
      '[{"description": "Jobs 1 & 2", "quantity": 1, "unit_price": 250}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002']::uuid[]
    )$$,
  'updating a draft with explicit p_cleaning_job_ids replaces linked jobs'
);

-- 11-13: lookup deduplicates across multiple jobs and excludes void by default.
select is(
  (select count(*) from public.get_invoices_for_cleaning_jobs(
    array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002']::uuid[]
  )),
  1::bigint,
  'one invoice covering two requested jobs is returned once'
);
select is(
  (select cardinality(cleaning_job_ids) from public.get_invoices_for_cleaning_jobs(
    array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002']::uuid[]
  )),
  2,
  'the returned row lists every matched cleaning job id'
);
select is(
  (select count(*) from public.get_invoices_for_cleaning_jobs(array[]::uuid[])),
  0::bigint,
  'an empty job id array returns no rows'
);

-- 14-17: void exclusion and inclusion.
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-02', null, null,
      '[{"description": "Voided", "quantity": 1, "unit_price": 100}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000001']::uuid[]
    )$$,
  'second draft created for job 1'
);
select lives_ok(
  $$select public.void_invoice(
      (select id from public.invoices where invoice_number = 'TC-20261202-01'),
      '20000000-0000-0000-0000-000000000001',
      'Mistake'
    )$$,
  'second draft voided'
);
select is(
  (select count(*) from public.get_invoices_for_cleaning_jobs(array['c3000000-0000-0000-0000-000000000001']::uuid[])),
  1::bigint,
  'void invoices are excluded by default'
);
select is(
  (select count(*) from public.get_invoices_for_cleaning_jobs(array['c3000000-0000-0000-0000-000000000001']::uuid[], true)),
  2::bigint,
  'void invoices are included when p_include_void is true'
);

-- 18-19: non-draft invoice blocks changes to invoice_cleaning_jobs.
select lives_ok(
  $$select public.issue_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'))$$,
  'first invoice issued'
);
select throws_ok(
  $$insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
    values ((select id from public.invoices where invoice_number = 'TC-20261201-01'), 'c3000000-0000-0000-0000-000000000003')$$,
  '23001',
  null,
  'cannot link a cleaning job to a sent invoice'
);
-- 20-23: replacing draft invoices atomically on save, and refusing non-drafts with 40001.
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-03', null, null,
      '[{"description": "Draft to replace", "quantity": 1, "unit_price": 200}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000003']::uuid[]
    )$$,
  'draft created for job 3'
);
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-04', null, null,
      '[{"description": "Combined", "quantity": 1, "unit_price": 200}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000003']::uuid[],
      array[(select id from public.invoices where invoice_number = 'TC-20261203-01')]::uuid[]
    )$$,
  'save_invoice discards superseded draft invoices when creating a replacement invoice'
);
select is(
  (select invoice_status_id from public.invoices where invoice_number = 'TC-20261203-01'),
  '20000000-0000-0000-0000-000000000004'::uuid,
  'the superseded draft is moved to Void'
);
select throws_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-05', null, null,
      '[{"description": "Refused", "quantity": 1, "unit_price": 100}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000001']::uuid[],
      array[(select id from public.invoices where invoice_number = 'TC-20261201-01')]::uuid[]
    )$$,
  '40001',
  null,
  'save_invoice refuses to discard an invoice that is already Sent'
);
reset role;

-- 24-25: User role can read via get_invoices_for_cleaning_jobs and cannot insert into invoice_cleaning_jobs.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select count(*) from public.get_invoices_for_cleaning_jobs(array['c3000000-0000-0000-0000-000000000001']::uuid[])),
  1::bigint,
  'a User can check existing invoices for cleaning jobs'
);
select throws_ok(
  $$insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
    values ((select id from public.invoices where invoice_number = 'TC-20261201-01'), 'c3000000-0000-0000-0000-000000000003')$$,
  '42501',
  null,
  'a User cannot insert into invoice_cleaning_jobs'
);
reset role;

select * from finish();
rollback;
```

#### Step 4. Reset local DB, regenerate TypeScript types, and clean up `cleaning_job_id` in existing test fixtures

Run:
```bash
pnpm db:reset
pnpm test:db
```
**Expect:** `db:reset` applies `0079_invoice_cleaning_jobs.sql`, regenerates `src/types/database.types.ts`, and `pnpm test:db` passes all pgTAP files including `rbac.test.sql`, `invoices.test.sql`, and `invoice_cleaning_jobs.test.sql`.

Now remove `cleaning_job_id: null,` from the three `InvoiceDetail` test fixtures so Phase 1 stays `typecheck`-clean:

1. `src/features/invoices/pages/InvoiceShow.test.tsx` (anchor: lines 67-71):
Find:
```ts
  client_id: null,
  bill_to_company_id: 'co2',
  cleaning_job_id: null,
  invoice_template_id: 't1',
```
Replace with:
```ts
  client_id: null,
  bill_to_company_id: 'co2',
  invoice_template_id: 't1',
```

2. `src/features/invoices/pages/InvoiceEdit.test.tsx` (anchor: lines 45-49):
Find:
```ts
  client_id: 'c1',
  bill_to_company_id: null,
  cleaning_job_id: null,
  invoice_template_id: 't1',
```
Replace with:
```ts
  client_id: 'c1',
  bill_to_company_id: null,
  invoice_template_id: 't1',
```

3. `src/features/invoices/utils/invoiceToFormValues.test.ts` (anchor: lines 12-16):
Find:
```ts
  client_id: 'c1',
  bill_to_company_id: null,
  cleaning_job_id: null,
  invoice_template_id: 't1',
```
Replace with:
```ts
  client_id: 'c1',
  bill_to_company_id: null,
  invoice_template_id: 't1',
```

**Gate:**
```bash
pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/
```
**Expect:** `typecheck` exits 0; all `src/features/invoices/` tests pass.

---

### Phase 2: Shared existing-invoice checker and multi-line/multi-job prefill (`src/shared/`)

#### Step 5. Move shared invoice status and formatting helpers into `src/shared/invoice-check/`

Create `src/shared/invoice-check/invoiceStatus.ts` with exactly this content:

```ts
// The four invoice statuses: fixed ids from supabase/seeds/20_invoice_statuses.sql (see 0022).
export const DRAFT_STATUS_ID = '20000000-0000-0000-0000-000000000001'
export const SENT_STATUS_ID = '20000000-0000-0000-0000-000000000002'
export const PAID_STATUS_ID = '20000000-0000-0000-0000-000000000003'
export const VOID_STATUS_ID = '20000000-0000-0000-0000-000000000004'

export interface InvoiceStatus {
  id: string
  name: string
  /** A colour of src/shared/color-motif, for the status pill. */
  motif: string
}

/** The invoice an action works on: its id, its number (for messages) and the status on screen. */
export interface InvoiceRef {
  id: string
  invoice_number: string
  status_id: string
}

/** Every status, in life-cycle order (the order of the status filter). */
export const INVOICE_STATUSES: readonly InvoiceStatus[] = [
  { id: DRAFT_STATUS_ID, name: 'Draft', motif: 'default' },
  { id: SENT_STATUS_ID, name: 'Sent', motif: 'blue' },
  { id: PAID_STATUS_ID, name: 'Paid', motif: 'green' },
  { id: VOID_STATUS_ID, name: 'Void', motif: 'red' },
]

/** The status with this id, or undefined for an unknown id. */
export function invoiceStatus(id: string | null | undefined): InvoiceStatus | undefined {
  return INVOICE_STATUSES.find((status) => status.id === id)
}
```

Create `src/shared/invoice-check/invoiceFormat.ts` with exactly this content:

```ts
import dayjs from 'dayjs'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })

/** An amount the database computed, in Canadian dollars, for example "$1,234.50". */
export function formatCad(amount: number): string {
  return CAD.format(amount)
}

/**
 * An invoice date (a plain `YYYY-MM-DD` date, no time zone) written out, for example "Dec 1, 2026".
 * A missing date gives "-".
 */
export function formatInvoiceDate(date: string | null | undefined): string {
  return date ? dayjs(date).format('MMM D, YYYY') : '-'
}
```

Edit `src/features/invoices/utils/invoiceStatus.ts` (anchor: lines 1-32):

Find:
```ts
// The four invoice statuses: fixed ids from supabase/seeds/20_invoice_statuses.sql (see 0022).
export const DRAFT_STATUS_ID = '20000000-0000-0000-0000-000000000001'
export const SENT_STATUS_ID = '20000000-0000-0000-0000-000000000002'
export const PAID_STATUS_ID = '20000000-0000-0000-0000-000000000003'
export const VOID_STATUS_ID = '20000000-0000-0000-0000-000000000004'

export interface InvoiceStatus {
  id: string
  name: string
  /** A colour of src/shared/color-motif, for the status pill. */
  motif: string
}

/** The invoice an action works on: its id, its number (for messages) and the status on screen. */
export interface InvoiceRef {
  id: string
  invoice_number: string
  status_id: string
}

/** Every status, in life-cycle order (the order of the status filter). */
export const INVOICE_STATUSES: readonly InvoiceStatus[] = [
  { id: DRAFT_STATUS_ID, name: 'Draft', motif: 'default' },
  { id: SENT_STATUS_ID, name: 'Sent', motif: 'blue' },
  { id: PAID_STATUS_ID, name: 'Paid', motif: 'green' },
  { id: VOID_STATUS_ID, name: 'Void', motif: 'red' },
]

/** The status with this id, or undefined for an unknown id. */
export function invoiceStatus(id: string | null | undefined): InvoiceStatus | undefined {
  return INVOICE_STATUSES.find((status) => status.id === id)
}
```
Replace with:
```ts
export {
  DRAFT_STATUS_ID,
  INVOICE_STATUSES,
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
  invoiceStatus,
  type InvoiceRef,
  type InvoiceStatus,
} from '@/shared/invoice-check/invoiceStatus'
```

Edit `src/features/invoices/utils/invoiceFormat.ts` (anchor: lines 1-17):

Find:
```ts
import dayjs, { type Dayjs } from 'dayjs'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })

/** An amount the database computed, in Canadian dollars, for example "$1,234.50". */
export function formatCad(amount: number): string {
  return CAD.format(amount)
}

/**
 * An invoice date (a plain `YYYY-MM-DD` date, no time zone) written out, for example "Dec 1, 2026".
 * A missing date gives "-".
 */
export function formatInvoiceDate(date: string | null | undefined): string {
  return date ? dayjs(date).format('MMM D, YYYY') : '-'
}
```
Replace with:
```ts
import dayjs, { type Dayjs } from 'dayjs'
export { formatCad, formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'
```

#### Step 6. Create the reusable checker API, modal, and hook in `src/shared/invoice-check/`

Create `src/shared/invoice-check/fetchInvoicesForCleaningJobs.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

/** An existing invoice linked to one or more of the checked cleaning jobs. */
export interface ExistingJobInvoice {
  id: string
  invoice_number: string
  invoice_date: string
  due_date: string | null
  bill_to_name: string
  bill_to_kind: 'client' | 'company'
  issued_by_name: string
  total: number
  status_id: string
  status_name: string
  cleaning_job_ids: string[]
}

export interface FetchInvoicesForCleaningJobsOptions {
  /** Include Void invoices too. Defaults to false (Draft, Sent and Paid only). */
  includeVoid?: boolean
}

/**
 * Finds existing invoices linked to any of `cleaningJobIds` (deduplicated per invoice).
 * Short-circuits to an empty array when `cleaningJobIds` is empty.
 */
export async function fetchInvoicesForCleaningJobs(
  client: AppSupabaseClient,
  cleaningJobIds: readonly string[],
  options: FetchInvoicesForCleaningJobsOptions = {},
): Promise<ExistingJobInvoice[]> {
  const uniqueIds = [...new Set(cleaningJobIds.filter((id) => id.trim() !== ''))]
  if (uniqueIds.length === 0) return []

  const { data, error } = await client.rpc('get_invoices_for_cleaning_jobs', {
    p_cleaning_job_ids: uniqueIds,
    p_include_void: options.includeVoid ?? false,
  })
  if (error) throw new Error(error.message)

  return (data ?? []).map((row) => ({
    id: row.id,
    invoice_number: row.invoice_number,
    invoice_date: row.invoice_date,
    due_date: row.due_date ?? null,
    bill_to_name: row.bill_to_name,
    bill_to_kind: row.bill_to_kind === 'company' ? 'company' : 'client',
    issued_by_name: row.issued_by_name,
    total: row.total,
    status_id: row.status_id,
    status_name: row.status_name,
    cleaning_job_ids: row.cleaning_job_ids ?? [],
  }))
}
```

Create `src/shared/invoice-check/fetchInvoicesForCleaningJobs.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchInvoicesForCleaningJobs } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchInvoicesForCleaningJobs', () => {
  it('returns an empty list without calling rpc when no job ids are given', async () => {
    const rpc = vi.fn()
    const client = { rpc } as unknown as AppSupabaseClient
    await expect(fetchInvoicesForCleaningJobs(client, [])).resolves.toEqual([])
    expect(rpc).not.toHaveBeenCalled()
  })

  it('deduplicates job ids, excludes void by default, and maps rows', async () => {
    const row = {
      id: 'i1',
      invoice_number: 'TT-20261201-01',
      invoice_date: '2026-12-01',
      due_date: null,
      bill_to_name: 'Xavier Ashby',
      bill_to_kind: 'client',
      issued_by_name: 'The Tidy Team',
      total: 150,
      status_id: SENT_STATUS_ID,
      status_name: 'Sent',
      cleaning_job_ids: ['j1', 'j2'],
    }
    const rpc = vi.fn().mockResolvedValue({ data: [row], error: null })
    const client = { rpc } as unknown as AppSupabaseClient

    await expect(fetchInvoicesForCleaningJobs(client, ['j1', 'j2', 'j1'])).resolves.toEqual([row])
    expect(rpc).toHaveBeenCalledWith('get_invoices_for_cleaning_jobs', {
      p_cleaning_job_ids: ['j1', 'j2'],
      p_include_void: false,
    })
  })

  it('forwards includeVoid when requested', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null })
    const client = { rpc } as unknown as AppSupabaseClient

    await fetchInvoicesForCleaningJobs(client, ['j1'], { includeVoid: true })
    expect(rpc).toHaveBeenCalledWith('get_invoices_for_cleaning_jobs', {
      p_cleaning_job_ids: ['j1'],
      p_include_void: true,
    })
  })

  it('throws the database error message', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'permission denied' } })
    const client = { rpc } as unknown as AppSupabaseClient

    await expect(fetchInvoicesForCleaningJobs(client, ['j1'])).rejects.toThrow('permission denied')
  })
})
```

Create `src/shared/invoice-check/ExistingInvoicesModal.tsx` with exactly this content:

```tsx
import { Alert, Button, Modal, Space, Table, type TableColumnsType } from 'antd'
import { Link } from 'react-router'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { formatCad, formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'
import { DRAFT_STATUS_ID, invoiceStatus, PAID_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'

export interface ExistingInvoicesModalProps {
  /** Non-empty list opens the modal; null or empty keeps it closed. */
  invoices: ExistingJobInvoice[] | null
  /** Optional map from cleaning job id to display label when checking multiple jobs. */
  jobLabels?: Record<string, string>
  /** Total number of cleaning jobs checked (clarifies single vs multi-job copy). */
  checkedJobCount?: number
  onClose: () => void
  /**
   * Callback to continue creating a single new invoice and discard the matching Draft invoice(s).
   * Ignored when any matched invoice is already Sent or Paid.
   */
  onProceedAnyway?: () => void
}

/**
 * Lists existing invoices that already reference one or more checked cleaning jobs:
 * - When all matches are Drafts: warns that continuing creates a single new invoice and discards
 *   the existing draft invoice(s) when saved.
 * - When any match is already Sent or Paid: blocks creation and instructs the user to remove the
 *   already-invoiced cleaning job(s) or void the existing invoice first.
 */
export function ExistingInvoicesModal({
  invoices,
  jobLabels,
  checkedJobCount,
  onClose,
  onProceedAnyway,
}: ExistingInvoicesModalProps) {
  const rows = invoices ?? []
  const open = rows.length > 0
  const hasMultipleJobs =
    (checkedJobCount ?? 0) > 1 ||
    jobLabels !== undefined ||
    rows.some((row) => row.cleaning_job_ids.length > 1)
  const hasNonDraft = rows.some((row) => row.status_id !== DRAFT_STATUS_ID)
  const hasPaid = rows.some((row) => row.status_id === PAID_STATUS_ID)
  const canDiscardDrafts = !hasNonDraft && onProceedAnyway !== undefined

  const columns: TableColumnsType<ExistingJobInvoice> = [
    {
      key: 'number',
      title: 'Invoice #',
      render: (_, record) => (
        <Link to={`/invoices/show/${record.id}`} onClick={onClose}>
          {record.invoice_number}
        </Link>
      ),
    },
    {
      key: 'date',
      title: 'Date',
      render: (_, record) => formatInvoiceDate(record.invoice_date),
    },
    {
      key: 'billTo',
      title: 'Bill to',
      dataIndex: 'bill_to_name',
    },
    ...(jobLabels
      ? [
          {
            key: 'jobs',
            title: 'Cleaning jobs',
            render: (_: unknown, record: ExistingJobInvoice) =>
              record.cleaning_job_ids.map((id) => jobLabels[id] ?? id).join(', '),
          },
        ]
      : []),
    {
      key: 'status',
      title: 'Status',
      render: (_, record) => (
        <ColorMotifTag motif={invoiceStatus(record.status_id)?.motif}>
          {record.status_name}
        </ColorMotifTag>
      ),
    },
    {
      key: 'total',
      title: 'Total',
      align: 'right',
      render: (_, record) => formatCad(record.total),
    },
    {
      key: 'action',
      title: 'Action',
      render: (_, record) => (
        <Link to={`/invoices/show/${record.id}`} onClick={onClose}>
          View
        </Link>
      ),
    },
  ]

  const proceedLabel =
    rows.length === 1 ? 'Discard draft & continue' : 'Discard drafts & continue'

  return (
    <Modal
      open={open}
      width={760}
      title={rows.length === 1 ? 'Existing invoice found' : 'Existing invoices found'}
      onCancel={onClose}
      footer={
        <Space>
          <Button onClick={onClose}>Close</Button>
          {canDiscardDrafts ? (
            <Button type="primary" onClick={onProceedAnyway}>
              {proceedLabel}
            </Button>
          ) : null}
        </Space>
      }
    >
      {hasNonDraft ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            hasPaid
              ? 'Cannot create invoice: an existing invoice has already been sent or paid'
              : 'Cannot create invoice: an existing invoice has already been sent'
          }
          description={
            hasMultipleJobs
              ? 'One or more selected cleaning jobs already belong to a sent or paid invoice. An invoice cannot be created unless you remove those cleaning jobs from the selection (or void the sent invoice first).'
              : 'This cleaning job already belongs to a sent or paid invoice. An invoice cannot be created unless you void the existing invoice first.'
          }
        />
      ) : (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            hasMultipleJobs
              ? 'Existing draft invoice(s) found for the selected cleaning jobs'
              : 'An existing draft invoice was found for this cleaning job'
          }
          description={
            hasMultipleJobs
              ? 'Continuing will create a single invoice covering all selected cleaning jobs and will discard the existing draft invoice(s) listed below once saved.'
              : 'Continuing will create a new invoice and will discard the existing draft invoice(s) listed below once saved.'
          }
        />
      )}
      <Table<ExistingJobInvoice>
        size="small"
        rowKey="id"
        pagination={false}
        scroll={{ x: 'max-content' }}
        dataSource={rows}
        columns={columns}
      />
    </Modal>
  )
}
```

Create `src/shared/invoice-check/ExistingInvoicesModal.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'

const DRAFT_1: ExistingJobInvoice = {
  id: 'f1000000-0000-0000-0000-000000000001',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: '2026-12-15',
  bill_to_name: 'Xavier Ashby',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 150,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
  cleaning_job_ids: ['j1'],
}

const DRAFT_2: ExistingJobInvoice = {
  ...DRAFT_1,
  id: 'f1000000-0000-0000-0000-000000000002',
  invoice_number: 'TT-20261202-01',
  invoice_date: '2026-12-02',
  total: 250,
  cleaning_job_ids: ['j1', 'j2'],
}

const SENT_1: ExistingJobInvoice = {
  ...DRAFT_1,
  id: 'f1000000-0000-0000-0000-000000000003',
  invoice_number: 'TT-20261203-01',
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
}

describe('ExistingInvoicesModal', () => {
  it('stays closed when invoices is null or empty', () => {
    const { rerender } = render(
      <MemoryRouter>
        <ExistingInvoicesModal invoices={null} onClose={vi.fn()} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()

    rerender(
      <MemoryRouter>
        <ExistingInvoicesModal invoices={[]} onClose={vi.fn()} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('warns that continuing creates a single invoice and discards existing drafts', async () => {
    const onClose = vi.fn()
    const onProceedAnyway = vi.fn()
    render(
      <MemoryRouter>
        <ExistingInvoicesModal
          invoices={[DRAFT_1, DRAFT_2]}
          checkedJobCount={2}
          jobLabels={{ j1: 'Dec 1 Clean', j2: 'Dec 2 Clean' }}
          onClose={onClose}
          onProceedAnyway={onProceedAnyway}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('dialog', { name: 'Existing invoices found' })).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'TT-20261201-01' })
    expect(link).toHaveAttribute('href', `/invoices/show/${DRAFT_1.id}`)
    expect(screen.getByText(/create a single invoice covering all selected cleaning jobs/i)).toBeInTheDocument()
    expect(screen.getByText(/discard the existing draft invoice/i)).toBeInTheDocument()
    expect(screen.getByText('Dec 1 Clean, Dec 2 Clean')).toBeInTheDocument()
    expect(screen.getByText('$150.00')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Discard drafts & continue' }))
    expect(onProceedAnyway).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('blocks invoice creation when any matching invoice is already Sent', () => {
    render(
      <MemoryRouter>
        <ExistingInvoicesModal
          invoices={[DRAFT_1, SENT_1]}
          checkedJobCount={2}
          jobLabels={{ j1: 'Dec 1 Clean', j2: 'Dec 2 Clean' }}
          onClose={vi.fn()}
          onProceedAnyway={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(
      screen.getByText('Cannot create invoice: an existing invoice has already been sent'),
    ).toBeInTheDocument()
    expect(screen.getByText(/remove those cleaning jobs from the selection/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Discard/i })).toBeNull()
  })
})
```

Create `src/shared/invoice-check/useInvoiceCreationCheck.ts` with exactly this content:

```ts
import { App } from 'antd'
import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { ExistingInvoicesModalProps } from '@/shared/invoice-check/ExistingInvoicesModal'
import {
  fetchInvoicesForCleaningJobs,
  type ExistingJobInvoice,
} from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { supabase } from '@/shared/supabase'
import { isUuid, writeList } from '@/shared/url/urlParams'

export interface CheckInvoicesTarget {
  /** One or more cleaning job IDs to check for existing non-void invoices. */
  cleaningJobIds: string[]
  /** Destination URL when no existing invoice blocks creation or drafts are discarded. */
  createUrl: string
  /** Optional job labels keyed by cleaning job ID when checking multiple jobs. */
  jobLabels?: Record<string, string>
}

interface PendingMatch {
  invoices: ExistingJobInvoice[]
  checkedJobCount: number
  createUrl: string
  jobLabels?: Record<string, string>
}

function appendReplaceDraftsParam(url: string, draftIds: readonly string[]): string {
  const valid = [...new Set(draftIds.filter(isUuid))]
  if (valid.length === 0) return url
  const [pathname = url, search = ''] = url.split('?')
  const params = new URLSearchParams(search)
  writeList(params, 'replaceDrafts', valid)
  const query = params.toString()
  return query === '' ? pathname : `${pathname}?${query}`
}

/**
 * Reusable pre-creation check for one or multiple cleaning jobs.
 * Navigates directly to `createUrl` when no non-void invoice exists; otherwise opens
 * `ExistingInvoicesModal` via `modalProps`. When all matches are Drafts, proceeding appends
 * `replaceDrafts` to `createUrl` so saving discards them atomically; Sent/Paid matches block creation.
 */
export function useInvoiceCreationCheck() {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const [checkingJobIds, setCheckingJobIds] = useState<string[]>([])
  const [pending, setPending] = useState<PendingMatch | null>(null)
  const inFlightRef = useRef(false)

  const checkAndProceed = useCallback(
    async (target: CheckInvoicesTarget) => {
      if (inFlightRef.current) return
      inFlightRef.current = true
      setCheckingJobIds(target.cleaningJobIds)
      try {
        const matches = await fetchInvoicesForCleaningJobs(supabase, target.cleaningJobIds)
        if (matches.length === 0) {
          void navigate(target.createUrl)
          return
        }
        setPending({
          invoices: matches,
          checkedJobCount: target.cleaningJobIds.length,
          createUrl: target.createUrl,
          jobLabels: target.jobLabels,
        })
      } catch (error) {
        const text =
          error instanceof Error && error.message !== ''
            ? error.message
            : 'Could not check existing invoices'
        void message.error(text)
      } finally {
        inFlightRef.current = false
        setCheckingJobIds([])
      }
    },
    [message, navigate],
  )

  const onClose = useCallback(() => {
    setPending(null)
  }, [])

  const canProceed =
    pending !== null && pending.invoices.every((invoice) => invoice.status_id === DRAFT_STATUS_ID)

  const onProceedAnyway = useCallback(() => {
    if (!pending || !pending.invoices.every((invoice) => invoice.status_id === DRAFT_STATUS_ID)) {
      return
    }
    const url = appendReplaceDraftsParam(
      pending.createUrl,
      pending.invoices.map((invoice) => invoice.id),
    )
    setPending(null)
    void navigate(url)
  }, [navigate, pending])

  const modalProps: ExistingInvoicesModalProps = {
    invoices: pending?.invoices ?? null,
    jobLabels: pending?.jobLabels,
    checkedJobCount: pending?.checkedJobCount,
    onClose,
    onProceedAnyway: canProceed ? onProceedAnyway : undefined,
  }

  return {
    isChecking: checkingJobIds.length > 0,
    checkingJobIds,
    checkAndProceed,
    modalProps,
  }
}
```

Create `src/shared/invoice-check/useInvoiceCreationCheck.test.tsx` with exactly this content:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import {
  useInvoiceCreationCheck,
  type CheckInvoicesTarget,
} from '@/shared/invoice-check/useInvoiceCreationCheck'

const fetchInvoicesForCleaningJobs = vi.fn()
const messageError = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: (...args: unknown[]) =>
    fetchInvoicesForCleaningJobs(...args) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) } }
})

const DRAFT_ID = 'f1000000-0000-0000-0000-000000000001'
const DRAFT_MATCH: ExistingJobInvoice = {
  id: DRAFT_ID,
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: null,
  bill_to_name: 'Xavier Ashby',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 150,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
  cleaning_job_ids: ['j1', 'j2'],
}

const SENT_MATCH: ExistingJobInvoice = {
  ...DRAFT_MATCH,
  id: 'f1000000-0000-0000-0000-000000000002',
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
}

function Harness({ target }: { target: CheckInvoicesTarget }) {
  const { checkAndProceed, isChecking, modalProps } = useInvoiceCreationCheck()
  const { pathname, search } = useLocation()
  return (
    <>
      <button
        type="button"
        disabled={isChecking}
        onClick={() => {
          void checkAndProceed(target)
        }}
      >
        Generate
      </button>
      <output data-testid="path">{`${pathname}${search}`}</output>
      <ExistingInvoicesModal {...modalProps} />
    </>
  )
}

function renderHarness(target: CheckInvoicesTarget) {
  return render(
    <App>
      <MemoryRouter initialEntries={['/cleaning-jobs']}>
        <Harness target={target} />
      </MemoryRouter>
    </App>,
  )
}

beforeEach(() => {
  fetchInvoicesForCleaningJobs.mockReset()
  messageError.mockReset()
})

describe('useInvoiceCreationCheck', () => {
  it('navigates immediately when no existing invoice matches', async () => {
    fetchInvoicesForCleaningJobs.mockResolvedValue([])
    renderHarness({ cleaningJobIds: ['j1'], createUrl: '/invoices/create?jobs=j1' })

    await userEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => {
      expect(screen.getByTestId('path')).toHaveTextContent('/invoices/create?jobs=j1')
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens the modal for multiple checked jobs and carries replaceDrafts when discarding drafts', async () => {
    fetchInvoicesForCleaningJobs.mockResolvedValue([DRAFT_MATCH])
    renderHarness({
      cleaningJobIds: ['j1', 'j2'],
      createUrl: '/invoices/create?jobs=j1,j2',
      jobLabels: { j1: 'Job 1', j2: 'Job 2' },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(await screen.findByRole('dialog', { name: 'Existing invoice found' })).toBeInTheDocument()
    expect(screen.getByText('Job 1, Job 2')).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/cleaning-jobs')

    await userEvent.click(screen.getByRole('button', { name: 'Discard draft & continue' }))
    expect(screen.getByTestId('path')).toHaveTextContent(
      `/invoices/create?jobs=j1%2Cj2&replaceDrafts=${DRAFT_ID}`,
    )
  })

  it('blocks proceeding when any matching invoice is already Sent', async () => {
    fetchInvoicesForCleaningJobs.mockResolvedValue([SENT_MATCH])
    renderHarness({
      cleaningJobIds: ['j1', 'j2'],
      createUrl: '/invoices/create?jobs=j1,j2',
    })

    await userEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(await screen.findByRole('dialog', { name: 'Existing invoice found' })).toBeInTheDocument()
    expect(
      screen.getByText('Cannot create invoice: an existing invoice has already been sent'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Discard/i })).toBeNull()
  })

  it('shows an error message and stays put when the check fails', async () => {
    fetchInvoicesForCleaningJobs.mockRejectedValue(new Error('network down'))
    renderHarness({ cleaningJobIds: ['j1'], createUrl: '/invoices/create?jobs=j1' })

    await userEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('network down')
    })
    expect(screen.getByTestId('path')).toHaveTextContent('/cleaning-jobs')
  })
})
```

#### Step 7. Extend `src/shared/invoice-prefill/` for `jobs`, multi-line prefill, and shared job URL/label builders

Edit `src/shared/invoice-prefill/invoicePrefill.ts` (anchor: lines 1-54):

Find:
```ts
// The values a Create invoice link may carry, so another page (a Done cleaning job's Invoice action)
// can open the form prefilled. They travel as URL search params, so refresh and Back keep them.
// Pure. Params: issuer, client, description, amount. A bad value is dropped; it never throws.
import { isUuid } from '@/shared/url/urlParams'

/** The longest item description the invoice form accepts. */
const MAX_DESCRIPTION_LENGTH = 500

export interface InvoicePrefill {
  /** The company that issues the invoice (cleaning_jobs.company_id). */
  issuerId?: string
  /** Who is billed (cleaning_jobs.client_id). */
  clientId?: string
  /** The single line's description (a cleaning job's notes, or its cleaning type names). */
  description?: string
  /** The single line's unit price (a cleaning job's rate). */
  amount?: number
}

/** A price with up to two decimals, 0 or more, at most nine digits before the point. */
function parseAmount(raw: string | null): number | undefined {
  if (raw === null || !/^\d{1,9}(\.\d{1,2})?$/.test(raw)) return undefined
  return Number(raw)
}

/** Writes the prefill as URL params. Empty or invalid values are left out. */
export function buildInvoicePrefillParams(prefill: InvoicePrefill): URLSearchParams {
  const params = new URLSearchParams()
  if (prefill.issuerId !== undefined && isUuid(prefill.issuerId)) {
    params.set('issuer', prefill.issuerId)
  }
  if (prefill.billToKind === 'company') {
    params.set('billTo', 'company')
    if (prefill.billToCompanyId !== undefined && isUuid(prefill.billToCompanyId)) {
      params.set('billToCompany', prefill.billToCompanyId)
    }
  } else if (prefill.clientId !== undefined && isUuid(prefill.clientId)) {
    params.set('client', prefill.clientId)
  }
  const description = prefill.description?.trim().slice(0, MAX_DESCRIPTION_LENGTH) ?? ''
  if (description !== '') params.set('description', description)
  if (prefill.amount !== undefined && Number.isFinite(prefill.amount) && prefill.amount >= 0) {
    params.set('amount', String(prefill.amount))
  }
  return params
}

/** Reads a prefill from URL params. Anything missing or invalid is left undefined. */
export function parseInvoicePrefill(params: URLSearchParams): InvoicePrefill {
  const issuer = params.get('issuer')
  const client = params.get('client')
  const description = params.get('description')?.trim().slice(0, MAX_DESCRIPTION_LENGTH) ?? ''
  return {
    issuerId: issuer !== null && isUuid(issuer) ? issuer : undefined,
    clientId: client !== null && isUuid(client) ? client : undefined,
    description: description === '' ? undefined : description,
    amount: parseAmount(params.get('amount')),
  }
}
```
Replace with:
```ts
// The values a Create invoice link may carry, so another page (Done cleaning job(s) or a client row)
// can open the form prefilled. They travel as URL search params, so refresh and Back keep them.
// Pure. Params: issuer, client, billTo, billToCompany, description, amount, lines, jobs, replaceDrafts. Never throws.
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { isUuid, readList, writeList } from '@/shared/url/urlParams'

/** The longest item description the invoice form accepts. */
const MAX_DESCRIPTION_LENGTH = 500

export interface InvoicePrefillLine {
  description: string
  amount?: number
}

export interface InvoicePrefill {
  /** The company that issues the invoice (cleaning_jobs.company_id or works_for_company_id). */
  issuerId?: string
  /** Whether the invoice bills a client or a company. */
  billToKind?: 'client' | 'company'
  /** Who is billed when `billToKind` is `'client'` (cleaning_jobs.client_id). */
  clientId?: string
  /** Who is billed when `billToKind` is `'company'` (e.g. a subcontractor company). */
  billToCompanyId?: string
  /** Single line description (used when `lines` has at most 1 item). */
  description?: string
  /** Single line unit price (used when `lines` has at most 1 item). */
  amount?: number
  /** Multiple prefilled lines (used when invoicing multiple jobs at once). */
  lines?: InvoicePrefillLine[]
  /** Cleaning job IDs that this invoice covers (stored in invoice_cleaning_jobs on save). */
  cleaningJobIds?: string[]
  /** Draft invoice IDs to discard (void) atomically when this new invoice is saved. */
  replaceDraftIds?: string[]
}

/** Minimal cleaning job shape needed to prefill an invoice URL and job labels. */
export interface InvoiceJobPrefillSource {
  id: string
  company_id: string
  client_id: string
  description: string
  rate: number
  schedule?: string
  cleaning_types: readonly { name: string }[]
}

/** A price with up to two decimals, 0 or more, at most nine digits before the point. */
function parseAmount(raw: unknown): number | undefined {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 && raw < 1_000_000_000 ? raw : undefined
  }
  if (typeof raw !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(raw)) return undefined
  return Number(raw)
}

function normalizeLine(line: InvoicePrefillLine): InvoicePrefillLine | null {
  const description = line.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
  const amount = parseAmount(line.amount)
  if (description === '' && amount === undefined) return null
  return amount === undefined ? { description } : { description, amount }
}

function parseLinesParam(raw: string | null): InvoicePrefillLine[] | undefined {
  if (!raw) return undefined
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return undefined
    const valid = parsed.flatMap((item) => {
      if (typeof item !== 'object' || item === null) return []
      const record = item as { description?: unknown; amount?: unknown }
      const description =
        typeof record.description === 'string'
          ? record.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
          : ''
      const amount = parseAmount(record.amount)
      if (description === '' && amount === undefined) return []
      return [amount === undefined ? { description } : { description, amount }]
    })
    return valid.length > 0 ? valid : undefined
  } catch {
    return undefined
  }
}

/** Writes the prefill as URL params. Empty or invalid values are left out. */
export function buildInvoicePrefillParams(prefill: InvoicePrefill): URLSearchParams {
  const params = new URLSearchParams()
  if (prefill.issuerId !== undefined && isUuid(prefill.issuerId)) {
    params.set('issuer', prefill.issuerId)
  }
  if (prefill.billToKind === 'company') {
    params.set('billTo', 'company')
    if (prefill.billToCompanyId !== undefined && isUuid(prefill.billToCompanyId)) {
      params.set('billToCompany', prefill.billToCompanyId)
    }
  } else if (prefill.clientId !== undefined && isUuid(prefill.clientId)) {
    params.set('client', prefill.clientId)
  }

  const normalizedLines = (prefill.lines ?? []).flatMap((line) => {
    const clean = normalizeLine(line)
    return clean ? [clean] : []
  })

  if (normalizedLines.length > 1) {
    params.set('lines', JSON.stringify(normalizedLines))
  } else {
    const single = normalizedLines[0]
    const description =
      (single?.description ?? prefill.description)?.trim().slice(0, MAX_DESCRIPTION_LENGTH) ?? ''
    const amount = single?.amount ?? prefill.amount
    if (description !== '') params.set('description', description)
    if (amount !== undefined && Number.isFinite(amount) && amount >= 0) {
      params.set('amount', String(amount))
    }
  }

  const jobs = [...new Set((prefill.cleaningJobIds ?? []).filter(isUuid))]
  writeList(params, 'jobs', jobs)
  const replaceDrafts = [...new Set((prefill.replaceDraftIds ?? []).filter(isUuid))]
  writeList(params, 'replaceDrafts', replaceDrafts)
  return params
}

/** Reads a prefill from URL params. Anything missing or invalid is left undefined. */
export function parseInvoicePrefill(params: URLSearchParams): InvoicePrefill {
  const issuer = params.get('issuer')
  const billToRaw = params.get('billTo')
  const billToKind =
    billToRaw === 'company' ? 'company' : billToRaw === 'client' ? 'client' : undefined
  const client = params.get('client')
  const billToCompany = params.get('billToCompany')
  const description = params.get('description')?.trim().slice(0, MAX_DESCRIPTION_LENGTH) ?? ''
  const lines = parseLinesParam(params.get('lines'))
  const jobs = readList(params, 'jobs', isUuid)
  const replaceDrafts = readList(params, 'replaceDrafts', isUuid)
  return {
    issuerId: issuer !== null && isUuid(issuer) ? issuer : undefined,
    billToKind,
    clientId: client !== null && isUuid(client) ? client : undefined,
    billToCompanyId:
      billToCompany !== null && isUuid(billToCompany) ? billToCompany : undefined,
    description: description === '' ? undefined : description,
    amount: parseAmount(params.get('amount')),
    lines,
    cleaningJobIds: jobs.length > 0 ? jobs : undefined,
    replaceDraftIds: replaceDrafts.length > 0 ? replaceDrafts : undefined,
  }
}

/** Line description for a cleaning job: its notes, or its cleaning-type names when blank. */
export function jobInvoiceLineDescription(
  job: Pick<InvoiceJobPrefillSource, 'description' | 'cleaning_types'>,
): string {
  const notes = job.description.trim()
  if (notes !== '') return notes
  return job.cleaning_types.map((type) => type.name).join(', ')
}

export interface BuildJobInvoiceUrlOptions {
  /** When billing different clients of a subcontractor company, the parent company issues it. */
  worksForCompanyId?: string | null
}

/**
 * Builds `/invoices/create?...` prefilled from one or more cleaning jobs within the same company.
 * Returns `'/invoices/create'` if jobs span multiple companies.
 */
export function buildCreateInvoiceUrlFromJobs(
  jobs: readonly InvoiceJobPrefillSource[],
  options: BuildJobInvoiceUrlOptions = {},
): string {
  const first = jobs[0]
  if (!first) return '/invoices/create'
  const allSameCompany = jobs.every((job) => job.company_id === first.company_id)
  if (!allSameCompany) return '/invoices/create'

  const allSameClient = jobs.every((job) => job.client_id === first.client_id)
  const billSubcontractor = !allSameClient && Boolean(options.worksForCompanyId)

  const params = buildInvoicePrefillParams({
    issuerId:
      billSubcontractor && options.worksForCompanyId ? options.worksForCompanyId : first.company_id,
    billToKind: billSubcontractor ? 'company' : 'client',
    clientId: allSameClient ? first.client_id : undefined,
    billToCompanyId: billSubcontractor ? first.company_id : undefined,
    lines: jobs.map((job) => ({
      description: jobInvoiceLineDescription(job),
      amount: job.rate,
    })),
    cleaningJobIds: jobs.map((job) => job.id),
  })
  const query = params.toString()
  return query === '' ? '/invoices/create' : `/invoices/create?${query}`
}

/** Human-readable job labels keyed by job id for the multi-job ExistingInvoicesModal column. */
export function buildInvoiceJobLabels(
  jobs: readonly Pick<InvoiceJobPrefillSource, 'id' | 'schedule' | 'rate'>[],
  timeZone: string,
): Record<string, string> {
  const labels: Record<string, string> = {}
  for (const job of jobs) {
    labels[job.id] = job.schedule
      ? `${formatSchedule(job.schedule, timeZone)} (${formatCad(job.rate)})`
      : formatCad(job.rate)
  }
  return labels
}
```

Edit `src/shared/invoice-prefill/invoicePrefill.test.ts` (anchor: lines 1-65):

Find:
```ts
import { describe, expect, it } from 'vitest'
import {
  buildInvoicePrefillParams,
  parseInvoicePrefill,
} from '@/shared/invoice-prefill/invoicePrefill'

const ISSUER = 'b0000000-0000-0000-0000-000000000001'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'

describe('buildInvoicePrefillParams', () => {
  it('writes every value as its own param', () => {
    const params = buildInvoicePrefillParams({
      issuerId: ISSUER,
      clientId: CLIENT,
      description: '6 hr deep clean: oven',
      amount: 150,
    })
    expect(params.toString()).toBe(
      `issuer=${ISSUER}&client=${CLIENT}&description=6+hr+deep+clean%3A+oven&amount=150`,
    )
  })

  it('leaves out empty and invalid values', () => {
    expect(
      buildInvoicePrefillParams({ issuerId: 'nope', clientId: '', description: '   ' }).toString(),
    ).toBe('')
    expect(buildInvoicePrefillParams({ amount: -1 }).toString()).toBe('')
  })
})

describe('parseInvoicePrefill', () => {
  it('reads a prefill back', () => {
    const params = new URLSearchParams(
      `issuer=${ISSUER}&client=${CLIENT}&description=Deep+clean&amount=150.5`,
    )
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      clientId: CLIENT,
      description: 'Deep clean',
      amount: 150.5,
    })
  })

  it('ignores bad values instead of failing', () => {
    const params = new URLSearchParams('issuer=nope&client=&description=%20%20&amount=abc')
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: undefined,
      clientId: undefined,
      description: undefined,
      amount: undefined,
    })
  })
```
Replace with:
```ts
import { describe, expect, it } from 'vitest'
import {
  buildCreateInvoiceUrlFromJobs,
  buildInvoiceJobLabels,
  buildInvoicePrefillParams,
  parseInvoicePrefill,
} from '@/shared/invoice-prefill/invoicePrefill'

const ISSUER = 'b0000000-0000-0000-0000-000000000001'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'
const JOB_1 = 'e3000000-0000-0000-0000-000000000001'
const JOB_2 = 'e3000000-0000-0000-0000-000000000002'
const DRAFT_1 = 'f1000000-0000-0000-0000-000000000001'

describe('buildInvoicePrefillParams', () => {
  it('writes single-line prefill and deduplicated job ids', () => {
    const params = buildInvoicePrefillParams({
      issuerId: ISSUER,
      clientId: CLIENT,
      description: '6 hr deep clean: oven',
      amount: 150,
      cleaningJobIds: [JOB_1, JOB_2, JOB_1],
      replaceDraftIds: [DRAFT_1],
    })
    expect(params.toString()).toBe(
      `issuer=${ISSUER}&client=${CLIENT}&description=6+hr+deep+clean%3A+oven&amount=150` +
        `&jobs=${encodeURIComponent(`${JOB_1},${JOB_2}`)}&replaceDrafts=${DRAFT_1}`,
    )
  })

  it('writes multi-line prefill as lines JSON when two or more lines are given', () => {
    const params = buildInvoicePrefillParams({
      issuerId: ISSUER,
      clientId: CLIENT,
      lines: [
        { description: 'Clean 1', amount: 120 },
        { description: 'Clean 2', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
    })
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      lines: [
        { description: 'Clean 1', amount: 120 },
        { description: 'Clean 2', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: undefined,
    })
  })

  it('leaves out empty and invalid values', () => {
    expect(
      buildInvoicePrefillParams({
        issuerId: 'nope',
        clientId: '',
        description: '   ',
        cleaningJobIds: ['nope'],
        replaceDraftIds: ['nope'],
      }).toString(),
    ).toBe('')
    expect(buildInvoicePrefillParams({ amount: -1 }).toString()).toBe('')
  })
})

describe('parseInvoicePrefill', () => {
  it('reads a prefill back', () => {
    const params = new URLSearchParams(
      `issuer=${ISSUER}&client=${CLIENT}&description=Deep+clean&amount=150.5&jobs=${JOB_1},${JOB_2}&replaceDrafts=${DRAFT_1}`,
    )
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: 'Deep clean',
      amount: 150.5,
      lines: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: [DRAFT_1],
    })
  })

  it('ignores bad values instead of failing', () => {
    const params = new URLSearchParams(
      'issuer=nope&client=&description=%20%20&amount=abc&lines=bad&jobs=nope&replaceDrafts=nope',
    )
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: undefined,
      billToKind: undefined,
      clientId: undefined,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      lines: undefined,
      cleaningJobIds: undefined,
      replaceDraftIds: undefined,
    })
  })
```

And append to the end of `src/shared/invoice-prefill/invoicePrefill.test.ts`:

Find:
```ts
    expect(parseInvoicePrefill(new URLSearchParams('description=+++')).description).toBeUndefined()
  })
})
```
Replace with:
```ts
    expect(parseInvoicePrefill(new URLSearchParams('description=+++')).description).toBeUndefined()
  })
})

describe('buildCreateInvoiceUrlFromJobs & buildInvoiceJobLabels', () => {
  it('builds a multi-line URL and labels for multiple jobs', () => {
    const url = buildCreateInvoiceUrlFromJobs([
      {
        id: JOB_1,
        company_id: ISSUER,
        client_id: CLIENT,
        description: 'Job 1',
        rate: 120,
        cleaning_types: [],
      },
      {
        id: JOB_2,
        company_id: ISSUER,
        client_id: CLIENT,
        description: '',
        rate: 180,
        cleaning_types: [{ name: 'Deep' }],
      },
    ])
    const params = new URLSearchParams(url.split('?')[1])
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      lines: [
        { description: 'Job 1', amount: 120 },
        { description: 'Deep', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: undefined,
    })

    const subCompany = 'b0000000-0000-0000-0000-000000000002'
    const otherClient = 'e1000000-0000-0000-0000-000000000005'
    const subUrl = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: subCompany,
          client_id: CLIENT,
          description: 'Job 1',
          rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: subCompany,
          client_id: otherClient,
          description: 'Job 2',
          rate: 180,
          cleaning_types: [],
        },
      ],
      { worksForCompanyId: ISSUER },
    )
    expect(parseInvoicePrefill(new URLSearchParams(subUrl.split('?')[1]))).toMatchObject({
      issuerId: ISSUER,
      billToKind: 'company',
      billToCompanyId: subCompany,
      clientId: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
    })

    expect(
      buildCreateInvoiceUrlFromJobs([
        {
          id: JOB_1,
          company_id: ISSUER,
          client_id: CLIENT,
          description: 'Job 1',
          rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: subCompany,
          client_id: otherClient,
          description: 'Job 2',
          rate: 180,
          cleaning_types: [],
        },
      ]),
    ).toBe('/invoices/create')

    const labels = buildInvoiceJobLabels(
      [{ id: JOB_1, schedule: '2026-12-01T09:00:00+00:00', rate: 120 }],
      'UTC',
    )
    expect(labels[JOB_1]).toContain('$120.00')
  })
})
```

**Gate:**
```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/
```
**Expect:** `lint`, `typecheck`, and all `src/shared/` tests pass with 0 errors.

---

### Phase 3: Invoices feature — linked cleaning jobs on Save, Create, Edit, and Show (`src/features/invoices/`)

#### Step 8. Update `fetchInvoice`, `saveInvoice`, `invoicePrefill`, `invoiceForm`, `invoiceToFormValues`, and `invoiceKeys`

1. Edit `src/features/invoices/utils/invoiceKeys.ts` (anchor: lines 10-18):

Find:
```ts
export const invoiceKeys = {
  all: ['invoices'] as const,
  list: (query: InvoiceQuery) => [...invoiceKeys.all, 'list', query] as const,
  detail: (id: string) => [...invoiceKeys.all, 'detail', id] as const,
  render: (body: unknown) => [...invoiceKeys.all, 'render', body] as const,
  templates: (companyId: string) => [...invoiceKeys.all, 'templates', companyId] as const,
  billing: (companyId: string) => [...invoiceKeys.all, 'billing', companyId] as const,
  clientJob: (clientId: string) => [...invoiceKeys.all, 'client-job', clientId] as const,
}
```
Replace with:
```ts
export const invoiceKeys = {
  all: ['invoices'] as const,
  list: (query: InvoiceQuery) => [...invoiceKeys.all, 'list', query] as const,
  detail: (id: string) => [...invoiceKeys.all, 'detail', id] as const,
  render: (body: unknown) => [...invoiceKeys.all, 'render', body] as const,
  templates: (companyId: string) => [...invoiceKeys.all, 'templates', companyId] as const,
  billing: (companyId: string) => [...invoiceKeys.all, 'billing', companyId] as const,
  clientJob: (clientId: string) => [...invoiceKeys.all, 'client-job', clientId] as const,
  jobOptions: (
    billToKind: string,
    clientId: string | undefined,
    billToCompanyId: string | undefined,
    selectedIds: readonly string[],
  ) => [...invoiceKeys.all, 'job-options', billToKind, clientId, billToCompanyId, selectedIds] as const,
}
```

2. Edit `src/features/invoices/api/fetchInvoice.ts` (anchor: lines 5-24):

Find:
```ts
const INVOICE_SELECT =
  '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant), ' +
  'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
  'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name)'

export type InvoiceDetail = Tables<'invoices'> & {
  invoice_lines: Pick<
    Tables<'invoice_lines'>,
    'position' | 'description' | 'quantity' | 'unit_price'
  >[]
  invoice_templates: { variant: string } | null
  issuer: { name: string } | null
  bill_to_company: { name: string } | null
  clients: { name: string } | null
}
```
Replace with:
```ts
const INVOICE_SELECT =
  '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant), ' +
  'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
  'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name), ' +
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

export type InvoiceDetail = Tables<'invoices'> & {
  invoice_lines: Pick<
    Tables<'invoice_lines'>,
    'position' | 'description' | 'quantity' | 'unit_price'
  >[]
  invoice_templates: { variant: string } | null
  issuer: { name: string } | null
  bill_to_company: { name: string } | null
  clients: { name: string } | null
  invoice_cleaning_jobs: InvoiceLinkedCleaningJob[]
}
```

3. Edit `src/features/invoices/api/fetchInvoice.test.ts` (anchor: lines 20-25):

Find:
```ts
    expect(select).toHaveBeenCalledWith(
      '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant), ' +
        'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
        'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name)',
    )
```
Replace with:
```ts
    expect(select).toHaveBeenCalledWith(
      '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant), ' +
        'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
        'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name), ' +
        'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, schedule, description, rate, clients(name)))',
    )
```

4. Create `src/features/invoices/api/fetchInvoiceJobOptions.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface InvoiceJobOption {
  id: string
  schedule: string
  rate: number
  description: string
  client_id: string
  client_name: string | null
}

interface QueryOptions {
  billToKind: 'client' | 'company'
  clientId: string | undefined
  billToCompanyId: string | undefined
  selectedIds: readonly string[]
}

const JOB_OPTION_SELECT = 'id, schedule, rate, description, client_id, clients(name)'

interface RawJobOption {
  id: string
  schedule: string
  rate: number
  description: string
  client_id: string
  clients: { name: string } | null
}

function mapRow(row: RawJobOption): InvoiceJobOption {
  return {
    id: row.id,
    schedule: row.schedule,
    rate: row.rate,
    description: row.description,
    client_id: row.client_id,
    client_name: row.clients?.name ?? null,
  }
}

/**
 * Loads selectable cleaning jobs for the Invoice form's Cleaning jobs picker, plus any already-linked
 * `selectedIds` so existing selections always keep their label.
 */
export async function fetchInvoiceJobOptions(
  client: AppSupabaseClient,
  options: QueryOptions,
): Promise<InvoiceJobOption[]> {
  let baseQuery = client
    .from('cleaning_jobs')
    .select(JOB_OPTION_SELECT)
    .order('schedule', { ascending: false })
    .limit(100)

  if (options.billToKind === 'client' && options.clientId) {
    baseQuery = baseQuery.eq('client_id', options.clientId)
  }

  const { data: primaryRows, error } = await baseQuery
  throwIfError(error)

  const byId = new Map<string, InvoiceJobOption>()
  for (const row of (primaryRows ?? []) as unknown as RawJobOption[]) {
    byId.set(row.id, mapRow(row))
  }

  const missingIds = [...new Set(options.selectedIds)].filter((id) => !byId.has(id))
  if (missingIds.length > 0) {
    const { data: extraRows, error: extraError } = await client
      .from('cleaning_jobs')
      .select(JOB_OPTION_SELECT)
      .in('id', missingIds)
    throwIfError(extraError)
    for (const row of (extraRows ?? []) as unknown as RawJobOption[]) {
      byId.set(row.id, mapRow(row))
    }
  }

  return [...byId.values()].sort((a, b) => b.schedule.localeCompare(a.schedule))
}
```

5. Create `src/features/invoices/api/fetchInvoiceJobOptions.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchInvoiceJobOptions } from '@/features/invoices/api/fetchInvoiceJobOptions'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchInvoiceJobOptions', () => {
  it('filters by client_id when billing a client and fetches missing selected jobs', async () => {
    const primary = [
      {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
        rate: 150,
        description: 'Clean 1',
        client_id: 'c1',
        clients: { name: 'Xavier Ashby' },
      },
    ]
    const extra = [
      {
        id: 'j2',
        schedule: '2026-12-02T09:00:00+00:00',
        rate: 200,
        description: 'Clean 2',
        client_id: 'c2',
        clients: { name: 'Yara Bexley' },
      },
    ]

    const eq = vi.fn().mockResolvedValue({ data: primary, error: null })
    const inFn = vi.fn().mockResolvedValue({ data: extra, error: null })
    const limit = vi.fn(() => ({ eq }))
    const order = vi.fn(() => ({ limit }))
    const select = vi.fn((_sel?: string) => ({ order, in: inFn }))
    const from = vi.fn(() => ({ select }))

    const result = await fetchInvoiceJobOptions({ from } as unknown as AppSupabaseClient, {
      billToKind: 'client',
      clientId: 'c1',
      billToCompanyId: undefined,
      selectedIds: ['j1', 'j2'],
    })

    expect(eq).toHaveBeenCalledWith('client_id', 'c1')
    expect(inFn).toHaveBeenCalledWith('id', ['j2'])
    expect(result.map((row) => row.id)).toEqual(['j2', 'j1'])
    expect(result[0]?.client_name).toBe('Yara Bexley')
  })
})
```

6. Create `src/features/invoices/hooks/useInvoiceJobOptions.ts` with exactly this content:

```ts
import { useQuery } from '@tanstack/react-query'
import { fetchInvoiceJobOptions } from '@/features/invoices/api/fetchInvoiceJobOptions'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** Selectable cleaning jobs for the Invoice form, keyed by bill-to target and selected ids. */
export function useInvoiceJobOptions(
  billToKind: 'client' | 'company',
  clientId: string | undefined,
  billToCompanyId: string | undefined,
  selectedIds: readonly string[],
) {
  return useQuery({
    queryKey: invoiceKeys.jobOptions(billToKind, clientId, billToCompanyId, selectedIds),
    queryFn: () =>
      fetchInvoiceJobOptions(supabase, { billToKind, clientId, billToCompanyId, selectedIds }),
  })
}
```

7. Create `src/features/invoices/hooks/useInvoiceJobOptions.test.tsx` with exactly this content:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useInvoiceJobOptions } from '@/features/invoices/hooks/useInvoiceJobOptions'

const fetchInvoiceJobOptions = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/invoices/api/fetchInvoiceJobOptions', () => ({
  fetchInvoiceJobOptions: (...args: unknown[]) => fetchInvoiceJobOptions(...args) as unknown,
}))

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useInvoiceJobOptions', () => {
  it('loads options for the current bill-to target', async () => {
    fetchInvoiceJobOptions.mockResolvedValue([])
    const { result } = renderHook(
      () => useInvoiceJobOptions('client', 'c1', undefined, ['j1']),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchInvoiceJobOptions).toHaveBeenCalledWith(
      {},
      { billToKind: 'client', clientId: 'c1', billToCompanyId: undefined, selectedIds: ['j1'] },
    )
  })
})
```

8. Edit `src/features/invoices/api/saveInvoice.ts` (anchor: lines 20-54):

Find:
```ts
  dueDate: string | null
  notes: string | null
  termsAndConditions: string | null
  lines: InvoiceLineInput[]
}

/**
 * Calls save_invoice: creates a draft (the database gives it its number) or replaces a draft's dates,
 * notes, terms and conditions and lines, compare-and-set on updated_at (40001 when it changed).
 * Returns the invoice id.
 */
export async function saveInvoice(
  client: AppSupabaseClient,
  input: SaveInvoiceInput,
): Promise<string> {
  const args = {
    p_invoice_id: input.invoiceId,
    p_expected_updated_at: input.expectedUpdatedAt,
    p_issued_by_company_id: input.issuedByCompanyId,
    p_client_id: input.clientId,
    p_bill_to_company_id: input.billToCompanyId,
    p_invoice_template_id: input.templateId,
    p_invoice_date: input.invoiceDate,
    p_due_date: input.dueDate,
    p_notes: input.notes,
    p_lines: input.lines,
    p_terms_and_conditions: input.termsAndConditions,
  }
```
Replace with:
```ts
  dueDate: string | null
  notes: string | null
  termsAndConditions: string | null
  lines: InvoiceLineInput[]
  /** Cleaning jobs covered by this invoice; null leaves existing links unchanged. */
  cleaningJobIds?: string[] | null
  /** Draft invoice IDs to discard (void) atomically when creating this invoice. */
  replaceDraftIds?: string[] | null
}

/**
 * Calls save_invoice: creates a draft (the database gives it its number) or replaces a draft's dates,
 * notes, terms and conditions and lines, compare-and-set on updated_at (40001 when it changed).
 * Returns the invoice id.
 */
export async function saveInvoice(
  client: AppSupabaseClient,
  input: SaveInvoiceInput,
): Promise<string> {
  const args = {
    p_invoice_id: input.invoiceId,
    p_expected_updated_at: input.expectedUpdatedAt,
    p_issued_by_company_id: input.issuedByCompanyId,
    p_client_id: input.clientId,
    p_bill_to_company_id: input.billToCompanyId,
    p_invoice_template_id: input.templateId,
    p_invoice_date: input.invoiceDate,
    p_due_date: input.dueDate,
    p_notes: input.notes,
    p_lines: input.lines,
    p_terms_and_conditions: input.termsAndConditions,
    p_cleaning_job_ids: input.cleaningJobIds ?? null,
    p_replace_draft_invoice_ids: input.replaceDraftIds ?? null,
  }
```

9. Edit `src/features/invoices/api/saveInvoice.test.ts` (anchor: lines 24-38):

Find:
```ts
    expect(client.rpc).toHaveBeenCalledWith('save_invoice', {
      p_invoice_id: null,
      p_expected_updated_at: null,
      p_issued_by_company_id: 'co1',
      p_client_id: 'c1',
      p_bill_to_company_id: null,
      p_invoice_template_id: 't1',
      p_invoice_date: '2026-12-09',
      p_due_date: null,
      p_notes: null,
      p_lines: [{ description: 'Deep clean', quantity: 2, unit_price: 100 }],
      p_terms_and_conditions: null,
    })
  })
```
Replace with:
```ts
    expect(client.rpc).toHaveBeenCalledWith('save_invoice', {
      p_invoice_id: null,
      p_expected_updated_at: null,
      p_issued_by_company_id: 'co1',
      p_client_id: 'c1',
      p_bill_to_company_id: null,
      p_invoice_template_id: 't1',
      p_invoice_date: '2026-12-09',
      p_due_date: null,
      p_notes: null,
      p_lines: [{ description: 'Deep clean', quantity: 2, unit_price: 100 }],
      p_terms_and_conditions: null,
      p_cleaning_job_ids: null,
      p_replace_draft_invoice_ids: null,
    })
  })

  it('forwards cleaningJobIds and replaceDraftIds when provided', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'i1', error: null }) }
    await saveInvoice(client as unknown as AppSupabaseClient, {
      ...input,
      cleaningJobIds: ['j1', 'j2'],
      replaceDraftIds: ['d1'],
    })
    expect(client.rpc).toHaveBeenCalledWith(
      'save_invoice',
      expect.objectContaining({
        p_cleaning_job_ids: ['j1', 'j2'],
        p_replace_draft_invoice_ids: ['d1'],
      }),
    )
  })
```

10. Edit `src/features/invoices/utils/invoiceForm.ts` (anchors: lines 30-58 and lines 115-137):

Find:
```ts
export interface InvoiceFormValues {
  issued_by_company_id?: string
  /** Who is billed: one of the clients, or a company. */
  bill_to_kind: 'client' | 'company'
  client_id?: string
  bill_to_company_id?: string
  /** The template style (invoice_templates.variant). */
  variant?: string
  invoice_date?: Dayjs
  due_date?: Dayjs | null
  notes?: string
  terms_and_conditions?: string
  lines?: InvoiceLineValues[]
}

/**
 * A new invoice: billed to a client, dated today, with the default notes and terms and one empty
 * line of quantity 1.
 */
export function newInvoiceValues(): InvoiceFormValues {
  return {
    bill_to_kind: 'client',
    invoice_date: dayjs(),
    due_date: null,
    notes: DEFAULT_INVOICE_NOTES,
    terms_and_conditions: DEFAULT_INVOICE_TERMS,
    lines: [{ description: '', quantity: 1, unit_price: null }],
  }
}
```
Replace with:
```ts
export interface InvoiceFormValues {
  issued_by_company_id?: string
  /** Who is billed: one of the clients, or a company. */
  bill_to_kind: 'client' | 'company'
  client_id?: string
  bill_to_company_id?: string
  /** Linked cleaning jobs saved in invoice_cleaning_jobs. */
  cleaning_job_ids?: string[]
  /** The template style (invoice_templates.variant). */
  variant?: string
  invoice_date?: Dayjs
  due_date?: Dayjs | null
  notes?: string
  terms_and_conditions?: string
  lines?: InvoiceLineValues[]
}

/**
 * A new invoice: billed to a client, dated today, with the default notes and terms and one empty
 * line of quantity 1.
 */
export function newInvoiceValues(): InvoiceFormValues {
  return {
    bill_to_kind: 'client',
    cleaning_job_ids: [],
    invoice_date: dayjs(),
    due_date: null,
    notes: DEFAULT_INVOICE_NOTES,
    terms_and_conditions: DEFAULT_INVOICE_TERMS,
    lines: [{ description: '', quantity: 1, unit_price: null }],
  }
}
```

Find:
```ts
export function toSaveInput(
  values: InvoiceFormValues,
  target: { invoiceId: string | null; expectedUpdatedAt: string | null; templateId: string },
): SaveInvoiceInput {
  const who = billTo(values)
  return {
    invoiceId: target.invoiceId,
    expectedUpdatedAt: target.expectedUpdatedAt,
    issuedByCompanyId: values.issued_by_company_id ?? '',
    clientId: who.client_id,
    billToCompanyId: who.bill_to_company_id,
    templateId: target.templateId,
    invoiceDate: values.invoice_date ? toIsoDate(values.invoice_date) : '',
    dueDate: values.due_date ? toIsoDate(values.due_date) : null,
    notes: trimmedOrNull(values.notes),
    termsAndConditions: trimmedOrNull(values.terms_and_conditions),
    lines: (values.lines ?? []).map((line) => ({
      description: line.description?.trim() ?? '',
      quantity: line.quantity ?? 0,
      unit_price: line.unit_price ?? 0,
    })),
  }
}
```
Replace with:
```ts
export function toSaveInput(
  values: InvoiceFormValues,
  target: {
    invoiceId: string | null
    expectedUpdatedAt: string | null
    templateId: string
    replaceDraftIds?: string[] | null
  },
): SaveInvoiceInput {
  const who = billTo(values)
  return {
    invoiceId: target.invoiceId,
    expectedUpdatedAt: target.expectedUpdatedAt,
    issuedByCompanyId: values.issued_by_company_id ?? '',
    clientId: who.client_id,
    billToCompanyId: who.bill_to_company_id,
    templateId: target.templateId,
    invoiceDate: values.invoice_date ? toIsoDate(values.invoice_date) : '',
    dueDate: values.due_date ? toIsoDate(values.due_date) : null,
    notes: trimmedOrNull(values.notes),
    termsAndConditions: trimmedOrNull(values.terms_and_conditions),
    cleaningJobIds: values.cleaning_job_ids ?? [],
    replaceDraftIds: target.replaceDraftIds ?? null,
    lines: (values.lines ?? []).map((line) => ({
      description: line.description?.trim() ?? '',
      quantity: line.quantity ?? 0,
      unit_price: line.unit_price ?? 0,
    })),
  }
}
```

11. Edit `src/features/invoices/utils/invoiceForm.test.ts` (anchor: lines 105-129):

Find:
```ts
      templateId: 't2',
      invoiceDate: '2026-12-09',
      dueDate: '2026-12-23',
      notes: 'Thanks!',
      termsAndConditions: 'Net 14',
      lines: [
        { description: 'Deep clean', quantity: 2, unit_price: 100 },
        { description: '', quantity: 1, unit_price: 5 },
      ],
    })
  })

  it('sends no due date, notes or terms when they are empty', () => {
    const input = toSaveInput(
      { ...filled, due_date: null, notes: '   ', terms_and_conditions: ' ' },
      { invoiceId: null, expectedUpdatedAt: null, templateId: 't1' },
    )
    expect(input).toMatchObject({
      invoiceId: null,
      dueDate: null,
      notes: null,
      termsAndConditions: null,
    })
  })
```
Replace with:
```ts
      templateId: 't2',
      invoiceDate: '2026-12-09',
      dueDate: '2026-12-23',
      notes: 'Thanks!',
      termsAndConditions: 'Net 14',
      cleaningJobIds: [],
      replaceDraftIds: null,
      lines: [
        { description: 'Deep clean', quantity: 2, unit_price: 100 },
        { description: '', quantity: 1, unit_price: 5 },
      ],
    })
  })

  it('sends no due date, notes or terms when they are empty and forwards cleaning_job_ids', () => {
    const input = toSaveInput(
      {
        ...filled,
        due_date: null,
        notes: '   ',
        terms_and_conditions: ' ',
        cleaning_job_ids: ['j1', 'j2'],
      },
      {
        invoiceId: null,
        expectedUpdatedAt: null,
        templateId: 't1',
        replaceDraftIds: ['d1'],
      },
    )
    expect(input).toMatchObject({
      invoiceId: null,
      dueDate: null,
      notes: null,
      termsAndConditions: null,
      cleaningJobIds: ['j1', 'j2'],
      replaceDraftIds: ['d1'],
    })
  })
```

12. Edit `src/features/invoices/utils/invoicePrefill.ts` and `invoicePrefill.test.ts`:

Replace `src/features/invoices/utils/invoicePrefill.ts` with:
```ts
// Turns a Create invoice prefill into the invoice form's starting values. Pure.
import type { InvoicePrefill } from '@/shared/invoice-prefill/invoicePrefill'
import { newInvoiceValues, type InvoiceFormValues } from '@/features/invoices/utils/invoiceForm'

/**
 * A new invoice (billed to a client, dated today, one empty line) with the prefill's values where
 * they are present: the issuing company, the billed client, linked cleaning jobs, and one or more
 * lines for the jobs' work.
 */
export function invoicePrefillValues(prefill: InvoicePrefill): InvoiceFormValues {
  const values = newInvoiceValues()
  const description = prefill.description?.trim() ?? ''
  const amount = prefill.amount
  const prefillLines =
    prefill.lines && prefill.lines.length > 0
      ? prefill.lines.map((line) => ({
          description: line.description.trim(),
          quantity: 1,
          unit_price: line.amount ?? null,
        }))
      : description !== '' || amount !== undefined
        ? [{ description, quantity: 1, unit_price: amount ?? null }]
        : undefined
  return {
    ...values,
    ...(prefill.issuerId ? { issued_by_company_id: prefill.issuerId } : {}),
    bill_to_kind: prefill.billToKind ?? 'client',
    ...(prefill.clientId ? { client_id: prefill.clientId } : {}),
    ...(prefill.billToCompanyId ? { bill_to_company_id: prefill.billToCompanyId } : {}),
    cleaning_job_ids: prefill.cleaningJobIds ?? [],
    ...(prefillLines ? { lines: prefillLines } : {}),
  }
}
```

Edit `src/features/invoices/utils/invoicePrefill.test.ts` (anchor: lines 8-24):

Find:
```ts
describe('invoicePrefillValues', () => {
  it('fills the issuer, the client and one line from the prefill', () => {
    const values = invoicePrefillValues({
      issuerId: ISSUER,
      clientId: CLIENT,
      description: 'Deep clean',
      amount: 150,
    })
    expect(values).toMatchObject({
      issued_by_company_id: ISSUER,
      bill_to_kind: 'client',
      client_id: CLIENT,
      lines: [{ description: 'Deep clean', quantity: 1, unit_price: 150 }],
    })
    expect(values.invoice_date).toBeDefined()
  })
```
Replace with:
```ts
describe('invoicePrefillValues', () => {
  it('fills the issuer, the client, cleaning job ids, and lines from the prefill', () => {
    const values = invoicePrefillValues({
      issuerId: ISSUER,
      clientId: CLIENT,
      lines: [
        { description: 'Deep clean', amount: 150 },
        { description: 'Oven clean', amount: 50 },
      ],
      cleaningJobIds: ['j1', 'j2'],
    })
    expect(values).toMatchObject({
      issued_by_company_id: ISSUER,
      bill_to_kind: 'client',
      client_id: CLIENT,
      cleaning_job_ids: ['j1', 'j2'],
      lines: [
        { description: 'Deep clean', quantity: 1, unit_price: 150 },
        { description: 'Oven clean', quantity: 1, unit_price: 50 },
      ],
    })
    expect(values.invoice_date).toBeDefined()
  })
```

13. Edit `src/features/invoices/utils/invoiceToFormValues.ts` and `invoiceToFormValues.test.ts`:

Replace `src/features/invoices/utils/invoiceToFormValues.ts` with:
```ts
import dayjs from 'dayjs'
import type { InvoiceDetail } from '@/features/invoices/api/fetchInvoice'
import type { InvoiceFormValues } from '@/features/invoices/utils/invoiceForm'

/** A saved draft as the invoice form's values, its lines in their saved order and its linked jobs. */
export function invoiceToFormValues(invoice: InvoiceDetail): InvoiceFormValues {
  return {
    issued_by_company_id: invoice.issued_by_company_id,
    bill_to_kind: invoice.client_id ? 'client' : 'company',
    client_id: invoice.client_id ?? undefined,
    bill_to_company_id: invoice.bill_to_company_id ?? undefined,
    cleaning_job_ids: invoice.invoice_cleaning_jobs.map((link) => link.cleaning_job_id),
    variant: invoice.invoice_templates?.variant,
    invoice_date: dayjs(invoice.invoice_date),
    due_date: invoice.due_date ? dayjs(invoice.due_date) : null,
    notes: invoice.notes ?? '',
    terms_and_conditions: invoice.terms_and_conditions ?? '',
    lines: [...invoice.invoice_lines]
      .sort((a, b) => a.position - b.position)
      .map((line) => ({
        description: line.description,
        quantity: line.quantity,
        unit_price: line.unit_price,
      })),
  }
}
```

Edit `src/features/invoices/utils/invoiceToFormValues.test.ts` (anchors: lines 33-39, lines 40-57):

Find:
```ts
  invoice_templates: { variant: 'modern' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: null,
  clients: { name: 'Ellen Park' },
}
```
Replace with:
```ts
  invoice_templates: { variant: 'modern' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: null,
  clients: { name: 'Ellen Park' },
  invoice_cleaning_jobs: [
    {
      cleaning_job_id: 'j1',
      cleaning_jobs: {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
        description: 'Deep clean',
        rate: 200,
        clients: { name: 'Ellen Park' },
      },
    },
  ],
}
```

Find:
```ts
      bill_to_kind: 'client',
      client_id: 'c1',
      bill_to_company_id: undefined,
      variant: 'modern',
```
Replace with:
```ts
      bill_to_kind: 'client',
      client_id: 'c1',
      bill_to_company_id: undefined,
      cleaning_job_ids: ['j1'],
      variant: 'modern',
```

#### Step 9. Add editable Cleaning jobs picker & `replaceDraftIds` to `InvoiceForm`, pass `replaceDraftIds` in `InvoiceCreate`, and display linked cleaning jobs on `InvoiceShow`

1. Edit `src/features/invoices/components/InvoiceForm.tsx` (anchors: lines 29-48, lines 58-66, line 92, lines 133-140, line 222, lines 253-259, lines 390-398):

Find:
```tsx
import { useBillingDetails } from '@/features/invoices/hooks/useBillingDetails'
import { useClientJobContact } from '@/features/invoices/hooks/useClientJobContact'
import { useDebouncedValue } from '@/features/invoices/hooks/useDebouncedValue'
import { useIssuerTemplates } from '@/features/invoices/hooks/useIssuerTemplates'
import { useRenderedInvoice } from '@/features/invoices/hooks/useRenderedInvoice'
```
Replace with:
```tsx
import { useBillingDetails } from '@/features/invoices/hooks/useBillingDetails'
import { useClientJobContact } from '@/features/invoices/hooks/useClientJobContact'
import { useDebouncedValue } from '@/features/invoices/hooks/useDebouncedValue'
import { useInvoiceJobOptions } from '@/features/invoices/hooks/useInvoiceJobOptions'
import { useIssuerTemplates } from '@/features/invoices/hooks/useIssuerTemplates'
import { useRenderedInvoice } from '@/features/invoices/hooks/useRenderedInvoice'
```

Find:
```tsx
import { errorMessage } from '@/features/invoices/utils/rpcError'
import { billingAddressSummary } from '@/shared/company/billingAddress'
import { supabase } from '@/shared/supabase'
```
Replace with:
```tsx
import { formatCad } from '@/features/invoices/utils/invoiceFormat'
import { errorMessage } from '@/features/invoices/utils/rpcError'
import { billingAddressSummary } from '@/shared/company/billingAddress'
import { supabase } from '@/shared/supabase'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```

Find:
```tsx
  const billedClientId =
    billToKind === 'client' ? (values?.client_id ?? initialValues.client_id) : undefined
  const clientJob = useClientJobContact(billedClientId)
```
Replace with:
```tsx
  const billedClientId =
    billToKind === 'client' ? (values?.client_id ?? initialValues.client_id) : undefined
  const clientJob = useClientJobContact(billedClientId)
  const { timeZone } = usePreferredTimeZone()
  const selectedJobIds = values?.cleaning_job_ids ?? initialValues.cleaning_job_ids ?? []
  const jobOptions = useInvoiceJobOptions(
    billToKind,
    billedClientId,
    billToCompanyId,
    selectedJobIds,
  )
  const jobSelectOptions = (jobOptions.data ?? []).map((job) => ({
    value: job.id,
    label: `${formatSchedule(job.schedule, timeZone)}${job.client_name ? ` — ${job.client_name}` : ''} (${formatCad(job.rate)})`,
  }))
```

Find:
```tsx
interface Props {
  /** null for a new invoice. */
  invoiceId: string | null
  /** The saved invoice's number when editing, so the preview shows it; omitted for a new one. */
  invoiceNumber?: string
  /** The draft's updated_at exactly as loaded (compare-and-set, 0019); null for a new invoice. */
  expectedUpdatedAt: string | null
  initialValues: InvoiceFormValues
}
```
Replace with:
```tsx
interface Props {
  /** null for a new invoice. */
  invoiceId: string | null
  /** The saved invoice's number when editing, so the preview shows it; omitted for a new one. */
  invoiceNumber?: string
  /** The draft's updated_at exactly as loaded (compare-and-set, 0019); null for a new invoice. */
  expectedUpdatedAt: string | null
  initialValues: InvoiceFormValues
  /** Draft invoice IDs to void atomically when saving this new invoice. */
  replaceDraftIds?: string[] | null
}
```

Find:
```tsx
export function InvoiceForm({ invoiceId, invoiceNumber, expectedUpdatedAt, initialValues }: Props) {
```
Replace with:
```tsx
export function InvoiceForm({
  invoiceId,
  invoiceNumber,
  expectedUpdatedAt,
  initialValues,
  replaceDraftIds = null,
}: Props) {
```

Find:
```tsx
      savedId = await saveInvoice(
        supabase,
        toSaveInput(all, { invoiceId, expectedUpdatedAt, templateId: template.id }),
      )
```
Replace with:
```tsx
      savedId = await saveInvoice(
        supabase,
        toSaveInput(all, { invoiceId, expectedUpdatedAt, templateId: template.id, replaceDraftIds }),
      )
```

Find:
```tsx
  return (
    <Row gutter={[24, 24]}>
      <Col xs={24} xl={11}>
        <Form<InvoiceFormValues>
```
Replace with:
```tsx
  return (
    <Row gutter={[24, 24]}>
      <Col xs={24} xl={11}>
        {replaceDraftIds && replaceDraftIds.length > 0 ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message={
              replaceDraftIds.length === 1
                ? 'Saving this invoice will discard the existing draft invoice.'
                : `Saving this invoice will discard ${String(replaceDraftIds.length)} existing draft invoices.`
            }
          />
        ) : null}
        <Form<InvoiceFormValues>

Find:
```tsx
              Update company details here
            </Button>
          ) : null}

          <Flex gap={16} wrap>
```
Replace with:
```tsx
              Update company details here
            </Button>
          ) : null}

          <Form.Item name="cleaning_job_ids" label="Cleaning jobs">
            <Select
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              maxTagCount="responsive"
              placeholder="Link cleaning jobs (optional)"
              loading={jobOptions.isLoading}
              options={jobSelectOptions}
            />
          </Form.Item>

          <Flex gap={16} wrap>
```

2. Edit `src/features/invoices/components/InvoiceForm.test.tsx` (anchors: lines 84-87, lines 354-360):

Find:
```tsx
vi.mock('@/features/invoices/hooks/useIssuerTemplates', () => ({
  useIssuerTemplates: () => ({ data: loaded.templates, isLoading: false }),
}))
```
Replace with:
```tsx
vi.mock('@/features/invoices/hooks/useIssuerTemplates', () => ({
  useIssuerTemplates: () => ({ data: loaded.templates, isLoading: false }),
}))
vi.mock('@/features/invoices/hooks/useInvoiceJobOptions', () => ({
  useInvoiceJobOptions: () => ({
    data: [
      {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
        rate: 120,
        description: 'Deep clean',
        client_id: 'c1',
        client_name: 'Ellen Park',
      },
      {
        id: 'j2',
        schedule: '2026-12-02T09:00:00+00:00',
        rate: 80,
        description: 'Regular clean',
        client_id: 'c1',
        client_name: 'Ellen Park',
      },
    ],
    isLoading: false,
  }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
```

Find:
```ts
        dueDate: null,
        notes: DEFAULT_INVOICE_NOTES,
        termsAndConditions: DEFAULT_INVOICE_TERMS,
        lines: [{ description: 'Deep clean', quantity: 1, unit_price: 120 }],
      },
    )
```
Replace with:
```ts
        dueDate: null,
        notes: DEFAULT_INVOICE_NOTES,
        termsAndConditions: DEFAULT_INVOICE_TERMS,
        cleaningJobIds: [],
        replaceDraftIds: null,
        lines: [{ description: 'Deep clean', quantity: 1, unit_price: 120 }],
      },
    )
```

Add a test at the end of `src/features/invoices/components/InvoiceForm.test.tsx`:

Find:
```ts
    expect(navigate).not.toHaveBeenCalled()
  })
})
```
Replace with:
```ts
    expect(navigate).not.toHaveBeenCalled()
  })

  it('loads and allows editing linked cleaning jobs before saving', async () => {
    renderForm({
      invoiceId: 'i1',
      expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
      initialValues: {
        ...newInvoiceValues(),
        issued_by_company_id: TIDY,
        client_id: 'c1',
        variant: 'classic',
        cleaning_job_ids: ['j1'],
        lines: [{ description: 'Deep clean', quantity: 1, unit_price: 120 }],
      },
    })
    await userEvent.click(screen.getByRole('combobox', { name: 'Cleaning jobs' }))
    await userEvent.click(await screen.findByTitle(/Dec 2, 2026.*\(\$80\.00\)/))
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          invoiceId: 'i1',
          cleaningJobIds: ['j1', 'j2'],
        }),
      )
    })
  })
})
```

3. Edit `src/features/invoices/pages/InvoiceCreate.tsx` (anchor: lines 13-21):

Find:
```tsx
export function InvoiceCreate() {
  const [params] = useSearchParams()
  const [initialValues] = useState(() => invoicePrefillValues(parseInvoicePrefill(params)))
  return (
    <Create title="Create invoice" footerButtons={() => null}>
      <InvoiceForm invoiceId={null} expectedUpdatedAt={null} initialValues={initialValues} />
    </Create>
  )
}
```
Replace with:
```tsx
export function InvoiceCreate() {
  const [params] = useSearchParams()
  const [prefill] = useState(() => parseInvoicePrefill(params))
  const [initialValues] = useState(() => invoicePrefillValues(prefill))
  return (
    <Create title="Create invoice" footerButtons={() => null}>
      <InvoiceForm
        invoiceId={null}
        expectedUpdatedAt={null}
        initialValues={initialValues}
        replaceDraftIds={prefill.replaceDraftIds ?? null}
      />
    </Create>
  )
}
```

4. Edit `src/features/invoices/pages/InvoiceCreate.test.tsx` (anchors: lines 40-46 and lines 61-71):

Find:
```ts
function lastProps() {
  return formProps.mock.lastCall?.[0] as {
    invoiceId: string | null
    expectedUpdatedAt: string | null
    initialValues: InvoiceFormValues
  }
}
```
Replace with:
```ts
function lastProps() {
  return formProps.mock.lastCall?.[0] as {
    invoiceId: string | null
    expectedUpdatedAt: string | null
    initialValues: InvoiceFormValues
    replaceDraftIds: string[] | null
  }
}
```

Find:
```ts
  it('prefills the issuer, client and line carried by the URL', () => {
    renderCreate(
      `/invoices/create?issuer=${ISSUER}&client=${CLIENT}&description=Deep+clean&amount=150`,
    )
    expect(lastProps().initialValues).toMatchObject({
      issued_by_company_id: ISSUER,
      client_id: CLIENT,
      lines: [{ description: 'Deep clean', quantity: 1, unit_price: 150 }],
    })
  })
```
Replace with:
```ts
  it('prefills the issuer, client, lines, job ids, and replaceDraftIds carried by the URL', () => {
    const job = 'e3000000-0000-0000-0000-000000000001'
    const draft = 'f1000000-0000-0000-0000-000000000001'
    renderCreate(
      `/invoices/create?issuer=${ISSUER}&client=${CLIENT}&description=Deep+clean&amount=150` +
        `&jobs=${job}&replaceDrafts=${draft}`,
    )
    expect(lastProps().initialValues).toMatchObject({
      issued_by_company_id: ISSUER,
      client_id: CLIENT,
      cleaning_job_ids: [job],
      lines: [{ description: 'Deep clean', quantity: 1, unit_price: 150 }],
    })
    expect(lastProps().replaceDraftIds).toEqual([draft])
  })
```

4. Edit `src/features/invoices/pages/InvoiceEdit.test.tsx` (anchor: lines 63-67):

Find:
```ts
  invoice_templates: { variant: 'classic' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: null,
  clients: { name: 'Ellen Park' },
}
```
Replace with:
```ts
  invoice_templates: { variant: 'classic' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: null,
  clients: { name: 'Ellen Park' },
  invoice_cleaning_jobs: [
    {
      cleaning_job_id: 'j1',
      cleaning_jobs: {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
        description: 'Deep clean',
        rate: 200,
        clients: { name: 'Ellen Park' },
      },
    },
  ],
}
```

5. Edit `src/features/invoices/pages/InvoiceShow.tsx` (anchors: lines 3-6, lines 20-23, line 34, lines 107-120):

Find:
```tsx
import { App, Button, Col, Descriptions, Row, Space, Typography } from 'antd'
import { useState } from 'react'
import { useParams } from 'react-router'
```
Replace with:
```tsx
import { App, Button, Col, Descriptions, Flex, Row, Space, Typography } from 'antd'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
```

Find:
```tsx
import { printInvoiceHtml } from '@/features/invoices/utils/printInvoiceHtml'
import { errorMessage } from '@/features/invoices/utils/rpcError'
```
Replace with:
```tsx
import { printInvoiceHtml } from '@/features/invoices/utils/printInvoiceHtml'
import { errorMessage } from '@/features/invoices/utils/rpcError'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```

Find:
```tsx
  const { id } = useParams()
  const { message } = App.useApp()
  const { data: invoice, isLoading, error } = useInvoice(id)
```
Replace with:
```tsx
  const { id } = useParams()
  const { message } = App.useApp()
  const { timeZone } = usePreferredTimeZone()
  const { data: invoice, isLoading, error } = useInvoice(id)
```

Find:
```tsx
                <Descriptions.Item label="Total">{formatCad(invoice.total)}</Descriptions.Item>
                <Descriptions.Item label="Notes">
```
Replace with:
```tsx
                <Descriptions.Item label="Total">{formatCad(invoice.total)}</Descriptions.Item>
                <Descriptions.Item label="Cleaning jobs">
                  {invoice.invoice_cleaning_jobs.length === 0 ? (
                    '-'
                  ) : (
                    <Flex vertical gap={4}>
                      {invoice.invoice_cleaning_jobs.map((link) => {
                        const job = link.cleaning_jobs
                        const label = job
                          ? `${formatSchedule(job.schedule, timeZone)}${job.clients?.name ? ` — ${job.clients.name}` : ''} (${formatCad(job.rate)})`
                          : link.cleaning_job_id
                        return (
                          <Link
                            key={link.cleaning_job_id}
                            to={`/cleaning-jobs/show/${link.cleaning_job_id}`}
                          >
                            {label}
                          </Link>
                        )
                      })}
                    </Flex>
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Notes">
```

6. Edit `src/features/invoices/pages/InvoiceShow.test.tsx` (anchors: lines 34-38, lines 85-89, lines 230-235):

Find:
```tsx
vi.mock('@/features/invoices/utils/printInvoiceHtml', () => ({ printInvoiceHtml }))
```
Replace with:
```tsx
vi.mock('@/features/invoices/utils/printInvoiceHtml', () => ({ printInvoiceHtml }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
```

Find:
```ts
  invoice_templates: { variant: 'classic' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: { name: 'Total Home Care' },
  clients: null,
}
```
Replace with:
```ts
  invoice_templates: { variant: 'classic' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: { name: 'Total Home Care' },
  clients: null,
  invoice_cleaning_jobs: [],
}
```

Find:
```ts
  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/show/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })
})
```
Replace with:
```ts
  it('links to each cleaning job covered by the invoice', () => {
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        invoice_cleaning_jobs: [
          {
            cleaning_job_id: 'j1',
            cleaning_jobs: {
              id: 'j1',
              schedule: '2026-12-01T09:00:00+00:00',
              description: 'Deep clean',
              rate: 150,
              clients: { name: 'Ellen Park' },
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    const jobLink = screen.getByRole('link', { name: /Ellen Park.*\$150\.00/ })
    expect(jobLink).toHaveAttribute('href', '/cleaning-jobs/show/j1')
  })

  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/show/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })
})
```

**Gate:**
```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/
```
**Expect:** `lint`, `typecheck`, and all `src/features/invoices/` tests pass with 0 errors.

---

### Phase 4: Cleaning Jobs List (single-row + multi-select bulk invoicing), Cleaning Job Show, and Clients List

#### Step 10. Update `invoiceCreateUrl` and wire single + bulk invoice checks in `CleaningJobList`

1. Replace `src/features/cleaning-jobs/utils/invoiceCreateUrl.ts` with:
```ts
// The Create invoice link of finished cleaning job(s). Delegates URL encoding to
// shared/invoice-prefill so Cleaning Jobs and Clients share one URL builder. Pure.
import {
  buildCreateInvoiceUrlFromJobs,
  type BuildJobInvoiceUrlOptions,
  type InvoiceJobPrefillSource,
} from '@/shared/invoice-prefill/invoicePrefill'

/**
 * The Create invoice URL prefilled from one or more Done cleaning jobs within the same company.
 */
export function invoiceCreateUrl(
  jobs: InvoiceJobPrefillSource | readonly InvoiceJobPrefillSource[],
  options?: BuildJobInvoiceUrlOptions,
): string {
  return buildCreateInvoiceUrlFromJobs(Array.isArray(jobs) ? jobs : [jobs], options)
}
```

2. Edit `src/features/cleaning-jobs/utils/invoiceCreateUrl.test.ts` (anchor: lines 5-46):

Find:
```ts
const COMPANY = 'b0000000-0000-0000-0000-000000000001'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'

function job(overrides: Partial<CleaningJobListRow> = {}): CleaningJobListRow {
  return {
    id: 'j1',
```
Replace with:
```ts
const JOB = 'e3000000-0000-0000-0000-000000000001'
const COMPANY = 'b0000000-0000-0000-0000-000000000001'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'

function job(overrides: Partial<CleaningJobListRow> = {}): CleaningJobListRow {
  return {
    id: JOB,
```

Find:
```ts
describe('invoiceCreateUrl', () => {
  it('prefills the issuer, client, line description and rate', () => {
    expect(invoiceCreateUrl(job())).toBe(
      `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
        '&description=6+hr+deep+clean%3A+oven&amount=150',
    )
  })
```
Replace with:
```ts
describe('invoiceCreateUrl', () => {
  it('prefills the issuer, client, line description, rate and job id', () => {
    expect(invoiceCreateUrl(job())).toBe(
      `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
        `&description=6+hr+deep+clean%3A+oven&amount=150&jobs=${JOB}`,
    )
  })
```

3. Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:

Find (line 9):
```tsx
import { Link, useNavigate } from 'react-router'
```
Replace with:
```tsx
import { Link } from 'react-router'
```

Find (line 22):
```tsx
import { Alert, Button, Empty, Rate, Space, Table, Tag, Typography, type TableProps } from 'antd'
```
Replace with:
```tsx
import { Alert, Button, Empty, Flex, Rate, Space, Table, Tag, Typography, type TableProps } from 'antd'
```

Find (lines 40-47):
```tsx
import type {
  Cleaner,
  CleaningJobListRow,
  CleaningStatus,
  CleaningType,
  CompanyCleaner,
  PreferredCleaner,
} from '@/types/db'
```
Replace with:
```tsx
import type {
  Cleaner,
  CleaningJobListRow,
  CleaningStatus,
  CleaningType,
  Company,
  CompanyCleaner,
  PreferredCleaner,
} from '@/types/db'
```

Find (line 55):
```tsx
import { invoiceCreateUrl } from '@/features/cleaning-jobs/utils/invoiceCreateUrl'
```
Replace with:
```tsx
import { invoiceCreateUrl } from '@/features/cleaning-jobs/utils/invoiceCreateUrl'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import { buildInvoiceJobLabels } from '@/shared/invoice-prefill/invoicePrefill'
```

Find (lines 89-96):
```tsx
export function CleaningJobList() {
  const { timeZone, isLoaded } = usePreferredTimeZone()
  const navigate = useNavigate()
  // The filters, sort and page live in the URL (T3C-F38), so refresh, Back and shared links work.
  const [query, setQuery] = useCleaningJobUrlQuery()
  const [feedbackJob, setFeedbackJob] = useState<CleaningJobListRow | null>(null)
  const [notesJob, setNotesJob] = useState<CleaningJobListRow | null>(null)
```
Replace with:
```tsx
export function CleaningJobList() {
  const { timeZone, isLoaded } = usePreferredTimeZone()
  const invoiceCheck = useInvoiceCreationCheck()
  // The filters, sort and page live in the URL (T3C-F38), so refresh, Back and shared links work.
  const [query, setQuery] = useCleaningJobUrlQuery()
  const [feedbackJob, setFeedbackJob] = useState<CleaningJobListRow | null>(null)
  const [notesJob, setNotesJob] = useState<CleaningJobListRow | null>(null)
  const [selectedJobsMap, setSelectedJobsMap] = useState<Record<string, CleaningJobListRow>>({})
```

Find (lines 150-159):
```tsx
  const { result: typeRows } = useList<CleaningType>({
    resource: 'cleaning_types',
    pagination: { mode: 'off' },
    // The filter bar already watches this resource live; a second live subscription to it throws.
    liveMode: 'off',
  })
```
Replace with:
```tsx
  const { result: typeRows } = useList<CleaningType>({
    resource: 'cleaning_types',
    pagination: { mode: 'off' },
    // The filter bar already watches this resource live; a second live subscription to it throws.
    liveMode: 'off',
  })
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    liveMode: 'off',
  })
```

Find (lines 222-225):
```tsx
  const setFilters = (filters: CleaningJobFilters) => {
    setQuery({ ...query, filters, page: 1 })
  }
```
Replace with:
```tsx
  const setFilters = (filters: CleaningJobFilters) => {
    setQuery({ ...query, filters, page: 1 })
  }

  const selectedJobIds = Object.keys(selectedJobsMap)
  const selectedJobs = Object.values(selectedJobsMap)
  const firstSelected = selectedJobs[0]
  const selectedCompanyId = firstSelected?.company_id
  const sameCompany =
    selectedCompanyId !== undefined &&
    selectedJobs.every((item) => item.company_id === selectedCompanyId)
  const selectedCompany =
    selectedCompanyId !== undefined
      ? companyRows.data.find((company) => company.id === selectedCompanyId)
      : undefined

  const rowSelection: TableProps<CleaningJobListRow>['rowSelection'] =
    canCreateInvoice?.can === true
      ? {
          selectedRowKeys: selectedJobIds,
          preserveSelectedRowKeys: true,
          getCheckboxProps: (record) => ({
            disabled:
              record.status_name !== DONE_STATUS_NAME ||
              (selectedCompanyId !== undefined && record.company_id !== selectedCompanyId),
            'aria-label': `Select ${record.client_name} job`,
          }),
          onChange: (keys, selectedRows) => {
            const keySet = new Set(keys.map(String))
            setSelectedJobsMap((prev) => {
              const next: Record<string, CleaningJobListRow> = {}
              for (const key of keySet) {
                const match = selectedRows.find((row) => row.id === key) ?? prev[key]
                if (match) next[key] = match
              }
              return next
            })
          },
        }
      : undefined
```

Find (lines 559-567):
```tsx
              {record.status_name === DONE_STATUS_NAME && canCreateInvoice?.can === true ? (
                // A finished job is invoiced instead of edited; the link prefills the invoice form.
                <Button
                  size="small"
                  icon={<FileTextOutlined />}
                  title="Create invoice"
                  aria-label={`Create invoice for ${record.client_name}`}
                  onClick={() => void navigate(invoiceCreateUrl(record))}
                />
              ) : (
```
Replace with:
```tsx
              {record.status_name === DONE_STATUS_NAME && canCreateInvoice?.can === true ? (
                // A finished job is invoiced instead of edited; check for existing invoices first.
                <Button
                  size="small"
                  icon={<FileTextOutlined />}
                  title="Create invoice"
                  aria-label={`Create invoice for ${record.client_name}`}
                  loading={invoiceCheck.checkingJobIds.includes(record.id)}
                  disabled={invoiceCheck.isChecking}
                  onClick={() => {
                    void invoiceCheck.checkAndProceed({
                      cleaningJobIds: [record.id],
                      createUrl: invoiceCreateUrl(record),
                    })
                  }}
                />
              ) : (
```

Find (lines 581-594):
```tsx
  }, [
    canCreateFeedback?.can,
    canCreateInvoice?.can,
    canEdit?.can,
    cleanerChoices,
    cleaningTypes,
    navigate,
    preferredPairs,
    query.sortBy,
    query.sortDir,
    statuses,
    timeZone,
    worksForCompany,
  ])
```
Replace with:
```tsx
  }, [
    canCreateFeedback?.can,
    canCreateInvoice?.can,
    canEdit?.can,
    cleanerChoices,
    cleaningTypes,
    invoiceCheck.checkAndProceed,
    invoiceCheck.checkingJobIds,
    invoiceCheck.isChecking,
    preferredPairs,
    query.sortBy,
    query.sortDir,
    statuses,
    timeZone,
    worksForCompany,
  ])
```

Find (lines 600-617):
```tsx
        {error && (
          <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
        )}
        <div ref={tableRef}>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleColumnDrag}
          >
            <SortableContext items={order} strategy={horizontalListSortingStrategy}>
              <Table<CleaningJobListRow>
                size="small"
                rowKey="id"
                dataSource={data?.rows ?? []}
                loading={isFetching}
```
Replace with:
```tsx
        {error && (
          <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
        )}
        {canCreateInvoice?.can === true && selectedJobs.length > 0 ? (
          <Flex
            gap={12}
            align="center"
            wrap
            style={{ marginBottom: 12 }}
            role="region"
            aria-label="Selected jobs actions"
          >
            <Typography.Text strong>{selectedJobs.length} selected</Typography.Text>
            <Button
              type="primary"
              size="small"
              icon={<FileTextOutlined />}
              disabled={!sameCompany || invoiceCheck.isChecking}
              loading={
                invoiceCheck.isChecking &&
                selectedJobIds.every((id) => invoiceCheck.checkingJobIds.includes(id))
              }
              onClick={() => {
                void invoiceCheck.checkAndProceed({
                  cleaningJobIds: selectedJobIds,
                  createUrl: invoiceCreateUrl(selectedJobs, {
                    worksForCompanyId: selectedCompany?.works_for_company_id,
                  }),
                  jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
                })
              }}
            >
              Create invoice
            </Button>
            <Button
              size="small"
              onClick={() => {
                setSelectedJobsMap({})
              }}
            >
              Clear selection
            </Button>
            {!sameCompany ? (
              <Typography.Text type="warning">
                Select Done jobs within the same company to create one invoice.
              </Typography.Text>
            ) : null}
          </Flex>
        ) : null}
        <div ref={tableRef}>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleColumnDrag}
          >
            <SortableContext items={order} strategy={horizontalListSortingStrategy}>
              <Table<CleaningJobListRow>
                size="small"
                rowKey="id"
                rowSelection={rowSelection}
                dataSource={data?.rows ?? []}
                loading={isFetching}
```

Find (lines 644-652):
```tsx
      <NotesModal
        notes={notesJob?.description ?? null}
        clientName={notesJob?.client_name ?? ''}
        onClose={() => {
          setNotesJob(null)
        }}
      />
    </List>
```
Replace with:
```tsx
      <NotesModal
        notes={notesJob?.description ?? null}
        clientName={notesJob?.client_name ?? ''}
        onClose={() => {
          setNotesJob(null)
        }}
      />
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </List>
```

4. Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`:

Find (lines 1-16):
```tsx
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_QUERY,
  type CleaningJobQuery,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { CleaningJobList } from '@/features/cleaning-jobs/pages/CleaningJobList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { CleaningJobListRow } from '@/types/db'

const useCleaningJobs = vi.fn()
```
Replace with:
```tsx
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_QUERY,
  type CleaningJobQuery,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { CleaningJobList } from '@/features/cleaning-jobs/pages/CleaningJobList'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { CleaningJobListRow } from '@/types/db'

const useCleaningJobs = vi.fn()
const fetchInvoicesForCleaningJobs = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: (...args: unknown[]) =>
    fetchInvoicesForCleaningJobs(...args) as unknown,
}))
```

Find (lines 52-79):
```tsx
    {
      id: '10000000-0000-0000-0000-000000000002',
      name: 'Confirmed',
      color_motif: 'cyan',
      sort_order: 2,
    },
  ],
}))
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: {
      data:
        resource === 'cleaning_statuses'
          ? statusMock.statuses
          : resource === 'cleaning_types'
            ? statusMock.cleaningTypes
            : resource === 'cleaners'
              ? statusMock.cleaners
              : resource === 'company_cleaners'
                ? statusMock.companyCleaners
                : resource === 'preferred_cleaners'
                  ? statusMock.preferredLinks
                  : [],
    },
  }),
  useCan: () => ({ data: { can: statusMock.canEdit } }),
}))
```
Replace with:
```tsx
    {
      id: '10000000-0000-0000-0000-000000000002',
      name: 'Confirmed',
      color_motif: 'cyan',
      sort_order: 2,
    },
  ],
  companies: [
    {
      id: 'b0000000-0000-0000-0000-000000000001',
      name: 'The Tidy Team',
      works_for_company_id: null,
    },
    {
      id: 'b0000000-0000-0000-0000-000000000002',
      name: 'Total Home Care',
      works_for_company_id: 'b0000000-0000-0000-0000-000000000001',
    },
  ],
}))
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: {
      data:
        resource === 'cleaning_statuses'
          ? statusMock.statuses
          : resource === 'cleaning_types'
            ? statusMock.cleaningTypes
            : resource === 'cleaners'
              ? statusMock.cleaners
              : resource === 'company_cleaners'
                ? statusMock.companyCleaners
                : resource === 'preferred_cleaners'
                  ? statusMock.preferredLinks
                  : resource === 'companies'
                    ? statusMock.companies
                    : [],
    },
  }),
  useCan: () => ({ data: { can: statusMock.canEdit } }),
}))
```

Find (lines 164-188):
```tsx
/** The list inside a router, opened at `url`. The list reads its query from the URL. */
function renderList(url = '/cleaning-jobs') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <CleaningJobList />
      <LocationProbe />
      <PathProbe />
    </MemoryRouter>,
  )
}

function lastQuery(): CleaningJobQuery {
  const call = useCleaningJobs.mock.calls.at(-1) as [CleaningJobQuery, string, boolean]
  return call[0]
}

beforeEach(() => {
  window.localStorage.clear()
  statusMock.canEdit = false
  useCleaningJobs.mockReturnValue({
    data: { rows: [job()], total: 1 },
    isFetching: false,
    error: null,
  })
})
```
Replace with:
```tsx
/** The list inside a router, opened at `url`. The list reads its query from the URL. */
function renderList(url = '/cleaning-jobs') {
  return render(
    <App>
      <MemoryRouter initialEntries={[url]}>
        <CleaningJobList />
        <LocationProbe />
        <PathProbe />
      </MemoryRouter>
    </App>,
  )
}

function lastQuery(): CleaningJobQuery {
  const call = useCleaningJobs.mock.calls.at(-1) as [CleaningJobQuery, string, boolean]
  return call[0]
}

beforeEach(() => {
  window.localStorage.clear()
  statusMock.canEdit = false
  fetchInvoicesForCleaningJobs.mockReset()
  fetchInvoicesForCleaningJobs.mockResolvedValue([])
  useCleaningJobs.mockReturnValue({
    data: { rows: [job()], total: 1 },
    isFetching: false,
    error: null,
  })
})
```

Find (lines 683-722):
```tsx
describe('CleaningJobList invoice action', () => {
  const COMPANY = 'b0000000-0000-0000-0000-000000000001'
  const CLIENT = 'e1000000-0000-0000-0000-000000000004'

  it('replaces Edit with Invoice on a Done job and opens Create invoice prefilled', async () => {
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [job({ status_name: 'Done', company_id: COMPANY, client_id: CLIENT })],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    const button = screen.getByRole('button', { name: 'Create invoice for Xavier Ashby' })
    expect(button).toHaveAttribute('title', 'Create invoice')
    await userEvent.click(button)
    expect(screen.getByTestId('path')).toHaveTextContent(
      `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
        '&description=6+hr+deep+clean%3A+oven&amount=150',
    )
  })

  it('keeps Edit on a job that is not Done', () => {
    statusMock.canEdit = true
    renderList()
    expect(screen.queryByRole('button', { name: /Create invoice/ })).toBeNull()
  })

  it('keeps Edit on a Done job for a user who may not create invoices', () => {
    useCleaningJobs.mockReturnValue({
      data: { rows: [job({ status_name: 'Done' })], total: 1 },
      isFetching: false,
      error: null,
    })
    renderList()
    expect(screen.queryByRole('button', { name: /Create invoice/ })).toBeNull()
  })
})
```
Replace with:
```tsx
describe('CleaningJobList invoice action', () => {
  const JOB_1 = 'e3000000-0000-0000-0000-000000000001'
  const JOB_2 = 'e3000000-0000-0000-0000-000000000002'
  const COMPANY = 'b0000000-0000-0000-0000-000000000001'
  const CLIENT = 'e1000000-0000-0000-0000-000000000004'

  it('checks for existing invoices and opens Create invoice prefilled when none exist', async () => {
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [job({ id: JOB_1, status_name: 'Done', company_id: COMPANY, client_id: CLIENT })],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    const button = screen.getByRole('button', { name: 'Create invoice for Xavier Ashby' })
    expect(button).toHaveAttribute('title', 'Create invoice')
    await userEvent.click(button)
    await waitFor(() => {
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
          `&description=6+hr+deep+clean%3A+oven&amount=150&jobs=${JOB_1}`,
      )
    })
    expect(fetchInvoicesForCleaningJobs).toHaveBeenCalledWith({}, [JOB_1])
  })

  it('opens the modal to discard an existing draft or blocks when a sent invoice exists', async () => {
    const DRAFT_ID = 'f1000000-0000-0000-0000-000000000001'
    statusMock.canEdit = true
    fetchInvoicesForCleaningJobs.mockResolvedValue([
      {
        id: DRAFT_ID,
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Xavier Ashby',
        bill_to_kind: 'client',
        issued_by_name: 'The Tidy Team',
        total: 150,
        status_id: DRAFT_STATUS_ID,
        status_name: 'Draft',
        cleaning_job_ids: [JOB_1],
      },
    ])
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [job({ id: JOB_1, status_name: 'Done', company_id: COMPANY, client_id: CLIENT })],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    await userEvent.click(screen.getByRole('button', { name: 'Create invoice for Xavier Ashby' }))
    expect(await screen.findByRole('dialog', { name: 'Existing invoice found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'TT-20261201-01' })).toHaveAttribute(
      'href',
      `/invoices/show/${DRAFT_ID}`,
    )
    expect(screen.getByTestId('path')).toHaveTextContent('/cleaning-jobs')

    await userEvent.click(screen.getByRole('button', { name: 'Discard draft & continue' }))
    expect(screen.getByTestId('path')).toHaveTextContent(
      `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
        `&description=6+hr+deep+clean%3A+oven&amount=150&jobs=${JOB_1}&replaceDrafts=${DRAFT_ID}`,
    )
  })

  it('blocks invoice creation when an existing invoice is already Sent', async () => {
    statusMock.canEdit = true
    fetchInvoicesForCleaningJobs.mockResolvedValue([
      {
        id: 'f1000000-0000-0000-0000-000000000002',
        invoice_number: 'TT-20261201-02',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Xavier Ashby',
        bill_to_kind: 'client',
        issued_by_name: 'The Tidy Team',
        total: 150,
        status_id: SENT_STATUS_ID,
        status_name: 'Sent',
        cleaning_job_ids: [JOB_1],
      },
    ])
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [job({ id: JOB_1, status_name: 'Done', company_id: COMPANY, client_id: CLIENT })],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    await userEvent.click(screen.getByRole('button', { name: 'Create invoice for Xavier Ashby' }))
    expect(await screen.findByRole('dialog', { name: 'Existing invoice found' })).toBeInTheDocument()
    expect(
      screen.getByText('Cannot create invoice: an existing invoice has already been sent'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Discard/i })).toBeNull()
  })

  it('allows multi-select only within the same company, disabling other companies checkboxes', async () => {
    const SUB_COMPANY = 'b0000000-0000-0000-0000-000000000002'
    const OTHER_CLIENT = 'e1000000-0000-0000-0000-000000000005'
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: JOB_1,
            status_name: 'Done',
            company_id: SUB_COMPANY,
            client_id: CLIENT,
            client_name: 'Xavier Ashby',
            description: 'Clean A',
            rate: 120,
          }),
          job({
            id: JOB_2,
            status_name: 'Done',
            company_id: SUB_COMPANY,
            client_id: OTHER_CLIENT,
            client_name: 'Yara Bexley',
            description: 'Clean B',
            rate: 180,
          }),
          job({
            id: 'e3000000-0000-0000-0000-000000000003',
            status_name: 'Done',
            company_id: COMPANY,
            client_id: 'e1000000-0000-0000-0000-000000000006',
            client_name: 'Zara Vance',
            description: 'Clean C',
            rate: 200,
          }),
        ],
        total: 3,
      },
      isFetching: false,
      error: null,
    })
    renderList()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Xavier Ashby job' }))
    // A job from another company cannot be combined into the same invoice.
    expect(screen.getByRole('checkbox', { name: 'Select Zara Vance job' })).toBeDisabled()
    // Another client's job within the same company stays selectable.
    const sameCompanyOtherClient = screen.getByRole('checkbox', { name: 'Select Yara Bexley job' })
    expect(sameCompanyOtherClient).toBeEnabled()
    await userEvent.click(sameCompanyOtherClient)

    const bar = screen.getByRole('region', { name: 'Selected jobs actions' })
    expect(within(bar).getByText('2 selected')).toBeInTheDocument()
    await userEvent.click(within(bar).getByRole('button', { name: 'Create invoice' }))

    await waitFor(() => {
      expect(fetchInvoicesForCleaningJobs).toHaveBeenCalledWith({}, [JOB_1, JOB_2])
    })
    expect(screen.getByTestId('path')).toHaveTextContent(
      `/invoices/create?issuer=${COMPANY}&billTo=company&billToCompany=${SUB_COMPANY}`,
    )
  })

  it('keeps Edit on a job that is not Done', () => {
    statusMock.canEdit = true
    renderList()
    expect(screen.queryByRole('button', { name: /Create invoice/ })).toBeNull()
  })

  it('keeps Edit on a Done job for a user who may not create invoices', () => {
    useCleaningJobs.mockReturnValue({
      data: { rows: [job({ status_name: 'Done' })], total: 1 },
      isFetching: false,
      error: null,
    })
    renderList()
    expect(screen.queryByRole('button', { name: /Create invoice/ })).toBeNull()
  })
})
```

#### Step 11. Add **Create invoice** (with existing-invoice check) to `CleaningJobShow`

1. Edit `src/features/cleaning-jobs/pages/CleaningJobShow.tsx` (anchors: lines 1-14, lines 51-69, lines 140-146):

Find:
```tsx
import { EditButton, Show } from '@refinedev/antd'
import { useOne } from '@refinedev/core'
import { Descriptions, Space, Typography } from 'antd'
import { useParams } from 'react-router'
import { JobFeedbackSection } from '@/features/cleaning-jobs/components/JobFeedbackSection'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
import { contactSummary } from '@/features/cleaning-jobs/utils/createJobForm'
import type { EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'
import { SHOW_JOB_SELECT } from '@/features/cleaning-jobs/utils/showJobQuery'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { AddressLink } from '@/shared/maps/AddressLink'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```
Replace with:
```tsx
import { FileTextOutlined } from '@ant-design/icons'
import { EditButton, Show } from '@refinedev/antd'
import { useCan, useOne } from '@refinedev/core'
import { Button, Descriptions, Space, Typography } from 'antd'
import { useParams } from 'react-router'
import { JobFeedbackSection } from '@/features/cleaning-jobs/components/JobFeedbackSection'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
import { contactSummary } from '@/features/cleaning-jobs/utils/createJobForm'
import type { EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'
import { invoiceCreateUrl } from '@/features/cleaning-jobs/utils/invoiceCreateUrl'
import { SHOW_JOB_SELECT } from '@/features/cleaning-jobs/utils/showJobQuery'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import { AddressLink } from '@/shared/maps/AddressLink'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```

Find:
```tsx
export function CleaningJobShow() {
  const { id } = useParams()
  const { timeZone } = usePreferredTimeZone()
  const { result: job, query } = useOne<ShowJobRow>({
    resource: 'cleaning_jobs',
    id,
    meta: { select: SHOW_JOB_SELECT },
    queryOptions: { enabled: id !== undefined },
  })
  const address = useCompleteAddress(job?.property_id)

  return (
    <Show
      resource="cleaning_jobs"
      recordItemId={id}
      canDelete={false}
      isLoading={query.isLoading}
      headerButtons={<EditButton resource="cleaning_jobs" recordItemId={id} />}
    >
```
Replace with:
```tsx
export function CleaningJobShow() {
  const { id } = useParams()
  const { timeZone } = usePreferredTimeZone()
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const invoiceCheck = useInvoiceCreationCheck()
  const { result: job, query } = useOne<ShowJobRow>({
    resource: 'cleaning_jobs',
    id,
    meta: { select: SHOW_JOB_SELECT },
    queryOptions: { enabled: id !== undefined },
  })
  const address = useCompleteAddress(job?.property_id)
  const canInvoice =
    job?.cleaning_statuses?.name === 'Done' &&
    canCreateInvoice?.can === true &&
    Boolean(job.clients?.company_id)

  return (
    <Show
      resource="cleaning_jobs"
      recordItemId={id}
      canDelete={false}
      isLoading={query.isLoading}
      headerButtons={
        canInvoice && job?.clients ? (
          <Button
            type="primary"
            icon={<FileTextOutlined />}
            loading={invoiceCheck.isChecking}
            onClick={() => {
              if (!job.clients) return
              void invoiceCheck.checkAndProceed({
                cleaningJobIds: [job.id],
                createUrl: invoiceCreateUrl({
                  id: job.id,
                  company_id: job.clients.company_id,
                  client_id: job.client_id,
                  description: job.description,
                  rate: job.rate,
                  cleaning_types: job.cleaning_job_cleaning_types.flatMap((row) =>
                    row.cleaning_types ? [row.cleaning_types] : [],
                  ),
                }),
              })
            }}
          >
            Create invoice
          </Button>
        ) : (
          <EditButton resource="cleaning_jobs" recordItemId={id} />
        )
      }
    >
```

Find:
```tsx
      <JobFeedbackSection jobId={id} clientName={job?.clients?.name ?? ''} timeZone={timeZone} />
    </Show>
```
Replace with:
```tsx
      <JobFeedbackSection jobId={id} clientName={job?.clients?.name ?? ''} timeZone={timeZone} />
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </Show>
```

2. Edit `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`:

Find (lines 1-17):
```tsx
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobShow } from '@/features/cleaning-jobs/pages/CleaningJobShow'

const useOneMock = vi.fn()

vi.mock('@refinedev/antd', () => ({
  Show: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => null,
}))
vi.mock('@refinedev/core', () => ({
  useOne: (...args: unknown[]) => useOneMock(...args) as unknown,
  useCan: () => ({ data: { can: false } }),
}))
```
Replace with:
```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobShow } from '@/features/cleaning-jobs/pages/CleaningJobShow'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'

const useOneMock = vi.fn()
const canMock = vi.hoisted(() => ({ canCreateInvoice: false }))
const fetchInvoicesForCleaningJobs = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: (...args: unknown[]) =>
    fetchInvoicesForCleaningJobs(...args) as unknown,
}))
vi.mock('@refinedev/antd', () => ({
  Show: ({
    headerButtons,
    children,
  }: {
    headerButtons?: ReactNode
    children: ReactNode
  }) => (
    <div>
      {headerButtons}
      {children}
    </div>
  ),
  EditButton: () => <button type="button">Edit</button>,
}))
vi.mock('@refinedev/core', () => ({
  useOne: (...args: unknown[]) => useOneMock(...args) as unknown,
  useCan: () => ({ data: { can: canMock.canCreateInvoice } }),
}))
```

Find (lines 34-46):
```tsx
function showJob() {
  return {
    id: 'j1',
    schedule: '2026-12-01T09:00:00+00:00',
    rate: 75.5,
    est_hours: 3,
    pets: 'Two dogs in the garden',
    description: LONG_NOTES,
    property_id: 'p1',
    contact_id: 'ct1',
    clients: { name: 'Xavier Ashby', company_id: 'co1', companies: { name: 'The Tidy Team' } },
```
Replace with:
```tsx
const JOB_ID = 'e3000000-0000-0000-0000-000000000001'
const CLIENT_ID = 'e1000000-0000-0000-0000-000000000004'
const COMPANY_ID = 'b0000000-0000-0000-0000-000000000001'

function showJob() {
  return {
    id: JOB_ID,
    client_id: CLIENT_ID,
    schedule: '2026-12-01T09:00:00+00:00',
    rate: 75.5,
    est_hours: 3,
    pets: 'Two dogs in the garden',
    description: LONG_NOTES,
    property_id: 'p1',
    contact_id: 'ct1',
    clients: {
      name: 'Xavier Ashby',
      company_id: COMPANY_ID,
      companies: { name: 'The Tidy Team' },
    },
```

Find (lines 71-87):
```tsx
function renderShow() {
  return render(
    <MemoryRouter initialEntries={['/cleaning-jobs/show/j1']}>
      <Routes>
        <Route path="/cleaning-jobs/show/:id" element={<CleaningJobShow />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useOneMock.mockReturnValue({
    result: showJob(),
    query: { isLoading: false },
  })
})
```
Replace with:
```tsx
function PathProbe() {
  const { pathname, search } = useLocation()
  return <output data-testid="path">{`${pathname}${search}`}</output>
}

function renderShow() {
  return render(
    <App>
      <MemoryRouter initialEntries={[`/cleaning-jobs/show/${JOB_ID}`]}>
        <Routes>
          <Route path="/cleaning-jobs/show/:id" element={<CleaningJobShow />} />
          <Route path="/invoices/create" element={<div>Create invoice page</div>} />
        </Routes>
        <PathProbe />
      </MemoryRouter>
    </App>,
  )
}

beforeEach(() => {
  canMock.canCreateInvoice = false
  fetchInvoicesForCleaningJobs.mockReset()
  fetchInvoicesForCleaningJobs.mockResolvedValue([])
  useOneMock.mockReturnValue({
    result: showJob(),
    query: { isLoading: false },
  })
})
```

Find (lines 146-150):
```tsx
  it('shows "No comment" for a feedback with no text', () => {
    renderShow()
    expect(screen.getByText('No comment')).toBeInTheDocument()
  })
})
```
Replace with:
```tsx
  it('shows "No comment" for a feedback with no text', () => {
    renderShow()
    expect(screen.getByText('No comment')).toBeInTheDocument()
  })

  it('offers Create invoice on a Done job and checks existing invoices before opening Create', async () => {
    const DRAFT_ID = 'f1000000-0000-0000-0000-000000000001'
    canMock.canCreateInvoice = true
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        description: 'Oven clean',
        cleaning_statuses: { name: 'Done', color_motif: 'green' },
      },
      query: { isLoading: false },
    })
    fetchInvoicesForCleaningJobs.mockResolvedValueOnce([
      {
        id: DRAFT_ID,
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Xavier Ashby',
        bill_to_kind: 'client',
        issued_by_name: 'The Tidy Team',
        total: 75.5,
        status_id: DRAFT_STATUS_ID,
        status_name: 'Draft',
        cleaning_job_ids: [JOB_ID],
      },
    ])
    renderShow()

    await userEvent.click(screen.getByRole('button', { name: 'Create invoice' }))
    expect(await screen.findByRole('dialog', { name: 'Existing invoice found' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Discard draft & continue' }))
    await waitFor(() => {
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=${COMPANY_ID}&client=${CLIENT_ID}` +
          `&description=Oven+clean&amount=75.5&jobs=${JOB_ID}&replaceDrafts=${DRAFT_ID}`,
      )
    })
  })
})
```

#### Step 12. Add bulk Done-job invoicing with existing-invoice check to `ClientList`

1. Create `src/features/clients/api/fetchDoneJobsForClient.ts` with exactly this content:

```ts
import type { InvoiceJobPrefillSource } from '@/shared/invoice-prefill/invoicePrefill'
import type { AppSupabaseClient } from '@/shared/supabase'

/** Fixed ID of the Done status (supabase/seeds/04_cleaning_statuses.sql). */
const DONE_STATUS_ID = '10000000-0000-0000-0000-000000000004'

const DONE_JOBS_SELECT =
  'id, schedule, rate, description, client_id, cleaning_job_cleaning_types(cleaning_types(name))'

interface RawDoneJob {
  id: string
  schedule: string
  rate: number
  description: string
  client_id: string
  cleaning_job_cleaning_types: { cleaning_types: { name: string } | null }[]
}

/**
 * Fetches all Done cleaning jobs for `clientId` (oldest first) so the Clients list can invoice
 * them together and check whether any already have an existing invoice.
 */
export async function fetchDoneJobsForClient(
  client: AppSupabaseClient,
  clientId: string,
  companyId: string,
): Promise<InvoiceJobPrefillSource[]> {
  const { data, error } = await client
    .from('cleaning_jobs')
    .select(DONE_JOBS_SELECT)
    .eq('client_id', clientId)
    .eq('cleaning_status_id', DONE_STATUS_ID)
    .order('schedule', { ascending: true })
  if (error) throw new Error(error.message)

  return ((data ?? []) as unknown as RawDoneJob[]).map((row) => ({
    id: row.id,
    company_id: companyId,
    client_id: row.client_id,
    description: row.description,
    rate: row.rate,
    schedule: row.schedule,
    cleaning_types: row.cleaning_job_cleaning_types.flatMap((link) =>
      link.cleaning_types ? [link.cleaning_types] : [],
    ),
  }))
}
```

2. Create `src/features/clients/api/fetchDoneJobsForClient.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchDoneJobsForClient } from '@/features/clients/api/fetchDoneJobsForClient'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchDoneJobsForClient', () => {
  it('queries Done jobs for the client and maps them for invoice prefill', async () => {
    const rows = [
      {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
        rate: 140,
        description: '4 hr regular clean',
        client_id: 'c1',
        cleaning_job_cleaning_types: [{ cleaning_types: { name: 'Regular' } }],
      },
    ]
    const order = vi.fn().mockResolvedValue({ data: rows, error: null })
    const eqStatus = vi.fn(() => ({ order }))
    const eqClient = vi.fn(() => ({ eq: eqStatus }))
    const select = vi.fn(() => ({ eq: eqClient }))
    const from = vi.fn(() => ({ select }))

    const result = await fetchDoneJobsForClient(
      { from } as unknown as AppSupabaseClient,
      'c1',
      'co1',
    )

    expect(from).toHaveBeenCalledWith('cleaning_jobs')
    expect(eqClient).toHaveBeenCalledWith('client_id', 'c1')
    expect(eqStatus).toHaveBeenCalledWith(
      'cleaning_status_id',
      '10000000-0000-0000-0000-000000000004',
    )
    expect(result).toEqual([
      {
        id: 'j1',
        company_id: 'co1',
        client_id: 'c1',
        description: '4 hr regular clean',
        rate: 140,
        schedule: '2026-12-01T09:00:00+00:00',
        cleaning_types: [{ name: 'Regular' }],
      },
    ])
  })
})
```

3. Edit `src/features/clients/pages/ClientList.tsx`:

Find (lines 1-20):
```tsx
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { EditButton, List } from '@refinedev/antd'
import { useList } from '@refinedev/core'
import { Alert, Button, Empty, Flex, Input, Select, Space, Table, type TableProps } from 'antd'
import type { ClientListRow, Company } from '@/types/db'
import { DeleteClientButton } from '@/features/clients/components/DeleteClientButton'
import { ClientContactDetails } from '@/features/clients/components/ClientContactDetails'
import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
import { useClients } from '@/features/clients/hooks/useClients'
import { useClientUrlQuery } from '@/features/clients/hooks/useClientUrlQuery'
import {
  CLIENT_PAGE_SIZES,
  DEFAULT_CLIENT_QUERY,
  type ClientSortKey,
} from '@/features/clients/utils/clientQuery'
import { CompanyTag } from '@/shared/company/CompanyTag'
```
Replace with:
```tsx
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FileTextOutlined } from '@ant-design/icons'
import { EditButton, List } from '@refinedev/antd'
import { useCan, useList } from '@refinedev/core'
import { Alert, App, Button, Empty, Flex, Input, Select, Space, Table, type TableProps } from 'antd'
import { useNavigate } from 'react-router'
import type { ClientListRow, Company } from '@/types/db'
import { fetchDoneJobsForClient } from '@/features/clients/api/fetchDoneJobsForClient'
import { DeleteClientButton } from '@/features/clients/components/DeleteClientButton'
import { ClientContactDetails } from '@/features/clients/components/ClientContactDetails'
import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
import { useClients } from '@/features/clients/hooks/useClients'
import { useClientUrlQuery } from '@/features/clients/hooks/useClientUrlQuery'
import {
  CLIENT_PAGE_SIZES,
  DEFAULT_CLIENT_QUERY,
  type ClientSortKey,
} from '@/features/clients/utils/clientQuery'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import {
  buildCreateInvoiceUrlFromJobs,
  buildInvoiceJobLabels,
  buildInvoicePrefillParams,
} from '@/shared/invoice-prefill/invoicePrefill'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```

Find (lines 34-36):
```tsx
export function ClientList() {
  const [query, setQuery] = useClientUrlQuery()
```
Replace with:
```tsx
export function ClientList() {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const { timeZone } = usePreferredTimeZone()
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const invoiceCheck = useInvoiceCreationCheck()
  const [invoicingClientId, setInvoicingClientId] = useState<string | null>(null)
  const [query, setQuery] = useClientUrlQuery()
```

Find (lines 126-132):
```tsx
  const applySearch = (text: string) => {
    setQuery({ ...query, search: text.trim(), page: 1 })
  }

  const sortOrderFor = (key: ClientSortKey): 'ascend' | 'descend' | null =>
```
Replace with:
```tsx
  const applySearch = (text: string) => {
    setQuery({ ...query, search: text.trim(), page: 1 })
  }

  const handleCreateInvoice = async (clientRow: ClientListRow) => {
    if (invoicingClientId !== null || invoiceCheck.isChecking) return
    setInvoicingClientId(clientRow.id)
    try {
      const doneJobs = await fetchDoneJobsForClient(supabase, clientRow.id, clientRow.company_id)
      if (doneJobs.length === 0) {
        const params = buildInvoicePrefillParams({
          issuerId: clientRow.company_id,
          clientId: clientRow.id,
        }).toString()
        void navigate(params === '' ? '/invoices/create' : `/invoices/create?${params}`)
        return
      }
      await invoiceCheck.checkAndProceed({
        cleaningJobIds: doneJobs.map((job) => job.id),
        createUrl: buildCreateInvoiceUrlFromJobs(doneJobs),
        jobLabels: buildInvoiceJobLabels(doneJobs, timeZone),
      })
    } catch (err) {
      const text =
        err instanceof Error && err.message !== ''
          ? err.message
          : 'Could not load cleaning jobs for client'
      void message.error(text)
    } finally {
      setInvoicingClientId(null)
    }
  }

  const sortOrderFor = (key: ClientSortKey): 'ascend' | 'descend' | null =>
```

Find (lines 255-270):
```tsx
            <Table.Column<ClientListRow>
              key="actions"
              title="Actions"
              render={(_, record) => (
                <Space>
                  <EditButton hideText size="small" recordItemId={record.id} />
                  <DeleteClientButton clientId={record.id} />
                </Space>
              )}
            />
          </Table>
        </div>
      </div>
    </List>
  )
}
```
Replace with:
```tsx
            <Table.Column<ClientListRow>
              key="actions"
              title="Actions"
              render={(_, record) => (
                <Space>
                  <EditButton hideText size="small" recordItemId={record.id} />
                  {canCreateInvoice?.can === true ? (
                    <Button
                      size="small"
                      icon={<FileTextOutlined />}
                      title="Create invoice"
                      aria-label={`Create invoice for ${record.name}`}
                      loading={invoicingClientId === record.id}
                      disabled={invoicingClientId !== null || invoiceCheck.isChecking}
                      onClick={() => {
                        void handleCreateInvoice(record)
                      }}
                    />
                  ) : null}
                  <DeleteClientButton clientId={record.id} />
                </Space>
              )}
            />
          </Table>
        </div>
      </div>
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </List>
  )
}
```

4. Edit `src/features/clients/pages/ClientList.test.tsx`:

Find (lines 1-35):
```tsx
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ClientList } from '@/features/clients/pages/ClientList'
import type { ClientListRow, ClientProperty } from '@/types/db'

const useClients = vi.fn()
const useClientProperties = vi.fn<
  (ids: string[]) => { properties: ClientProperty[]; isLoaded: boolean }
>(() => ({ properties: [], isLoaded: false }))

vi.mock('@/features/clients/hooks/useClients', () => ({
  useClients: (query: unknown) => useClients(query) as unknown,
}))

vi.mock('@/features/clients/hooks/useClientProperties', () => ({
  useClientProperties: (ids: string[]) => useClientProperties(ids),
}))

vi.mock('@/features/clients/components/DeleteClientButton', () => ({
  DeleteClientButton: () => <button type="button">delete</button>,
}))

vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: companies } }),
}))
```
Replace with:
```tsx
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { MemoryRouter, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ClientList } from '@/features/clients/pages/ClientList'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import type { ClientListRow, ClientProperty } from '@/types/db'

const useClients = vi.fn()
const useClientProperties = vi.fn<
  (ids: string[]) => { properties: ClientProperty[]; isLoaded: boolean }
>(() => ({ properties: [], isLoaded: false }))
const fetchDoneJobsForClient = vi.fn()
const fetchInvoicesForCleaningJobs = vi.fn()
const accessMock = vi.hoisted(() => ({ canCreateInvoice: false }))

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: (...args: unknown[]) =>
    fetchInvoicesForCleaningJobs(...args) as unknown,
}))
vi.mock('@/features/clients/api/fetchDoneJobsForClient', () => ({
  fetchDoneJobsForClient: (...args: unknown[]) => fetchDoneJobsForClient(...args) as unknown,
}))
vi.mock('@/features/clients/hooks/useClients', () => ({
  useClients: (query: unknown) => useClients(query) as unknown,
}))

vi.mock('@/features/clients/hooks/useClientProperties', () => ({
  useClientProperties: (ids: string[]) => useClientProperties(ids),
}))

vi.mock('@/features/clients/components/DeleteClientButton', () => ({
  DeleteClientButton: () => <button type="button">delete</button>,
}))

vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: companies } }),
  useCan: () => ({ data: { can: accessMock.canCreateInvoice } }),
}))
```

Find (lines 84-108):
```tsx
/** Shows the URL query so a test can see what a click or a search wrote. */
function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.search}</div>
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ClientList />
      <LocationProbe />
    </MemoryRouter>,
  )
}

function location() {
  return screen.getByTestId('location').textContent
}

beforeEach(() => {
  vi.clearAllMocks()
  useClientProperties.mockReturnValue({ properties: [], isLoaded: false })
  useClients.mockReturnValue({ data: { rows, total: rows.length }, isFetching: false, error: null })
})
```
Replace with:
```tsx
/** Shows the URL query so a test can see what a click or a search wrote. */
function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.search}</div>
}

function PathProbe() {
  const location = useLocation()
  return <div data-testid="path">{`${location.pathname}${location.search}`}</div>
}

function renderAt(url: string) {
  return render(
    <App>
      <MemoryRouter initialEntries={[url]}>
        <ClientList />
        <LocationProbe />
        <PathProbe />
      </MemoryRouter>
    </App>,
  )
}

function location() {
  return screen.getByTestId('location').textContent
}

beforeEach(() => {
  vi.clearAllMocks()
  accessMock.canCreateInvoice = false
  fetchDoneJobsForClient.mockResolvedValue([])
  fetchInvoicesForCleaningJobs.mockResolvedValue([])
  useClientProperties.mockReturnValue({ properties: [], isLoaded: false })
  useClients.mockReturnValue({ data: { rows, total: rows.length }, isFetching: false, error: null })
})
```

Find (lines 187-194):
```tsx
  it('says what it searched for when nothing matches, and clears the filters', async () => {
    useClients.mockReturnValue({ data: { rows: [], total: 0 }, isFetching: false, error: null })
    renderAt('/clients?q=zzz')
    expect(screen.getByText('No clients match "zzz"')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })
})
```
Replace with:
```tsx
  it('says what it searched for when nothing matches, and clears the filters', async () => {
    useClients.mockReturnValue({ data: { rows: [], total: 0 }, isFetching: false, error: null })
    renderAt('/clients?q=zzz')
    expect(screen.getByText('No clients match "zzz"')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })

  it('checks Done jobs of a client before invoicing and lists matching drafts in the modal', async () => {
    const job1 = 'e3000000-0000-0000-0000-000000000001'
    const job2 = 'e3000000-0000-0000-0000-000000000002'
    const draftId = 'f1000000-0000-0000-0000-000000000001'
    const clientUuid = 'e1000000-0000-0000-0000-000000000004'
    accessMock.canCreateInvoice = true
    const [firstRow] = rows
    if (!firstRow) throw new Error('missing row')
    useClients.mockReturnValue({
      data: { rows: [{ ...firstRow, id: clientUuid, company_id: CO1 }], total: 1 },
      isFetching: false,
      error: null,
    })
    fetchDoneJobsForClient.mockResolvedValue([
      {
        id: job1,
        company_id: CO1,
        client_id: clientUuid,
        description: 'Clean 1',
        rate: 120,
        schedule: '2026-12-01T09:00:00+00:00',
        cleaning_types: [],
      },
      {
        id: job2,
        company_id: CO1,
        client_id: clientUuid,
        description: 'Clean 2',
        rate: 180,
        schedule: '2026-12-02T09:00:00+00:00',
        cleaning_types: [],
      },
    ])
    fetchInvoicesForCleaningJobs.mockResolvedValue([
      {
        id: draftId,
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Xavier Ashby',
        bill_to_kind: 'client',
        issued_by_name: 'The Tidy Team',
        total: 120,
        status_id: DRAFT_STATUS_ID,
        status_name: 'Draft',
        cleaning_job_ids: [job1],
      },
    ])

    renderAt('/clients')
    await userEvent.click(screen.getByRole('button', { name: 'Create invoice for Xavier Ashby' }))
    expect(await screen.findByRole('dialog', { name: 'Existing invoice found' })).toBeInTheDocument()
    expect(fetchInvoicesForCleaningJobs).toHaveBeenCalledWith({}, [job1, job2])

    await userEvent.click(screen.getByRole('button', { name: 'Discard draft & continue' }))
    await waitFor(() => {
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=${CO1}&client=${clientUuid}`,
      )
      expect(screen.getByTestId('path')).toHaveTextContent(`replaceDrafts=${draftId}`)
    })
  })
})
```

#### Step 13. Update `AGENTS.md` and `docs/architecture/0022-Invoices.md`

1. Edit `AGENTS.md` (anchor: lines 78-81):

Find:
```
    company/                   CompanyTag, the company pill, and billingAddressSummary (the one-line billing address)
    invoice-prefill/           the values a Create invoice link carries in the URL (a Done cleaning job prefills it)
    maps/                      AddressLink and googleMapsUrl (Google Maps links)
```
Replace with:
```
    company/                   CompanyTag, the company pill, and billingAddressSummary (the one-line billing address)
    invoice-check/             reusable check and modal for existing invoices on 1 or N cleaning jobs
    invoice-prefill/           the values a Create invoice link carries in the URL (Done cleaning job(s) prefill it)
    maps/                      AddressLink and googleMapsUrl (Google Maps links)
```

2. Edit `docs/architecture/0022-Invoices.md` (anchors: lines 10, 16, 22, 30):

Find:
```markdown
An invoice is issued **by a company** (`issued_by_company_id`, The Tidy Team by default in the app) and billed to **a client or a company** (exactly one of `client_id` and `bill_to_company_id`, check constraint `invoices_bill_to_one`). It is no longer tied to a cleaning job (`cleaning_job_id` is optional).
```
Replace with:
```markdown
An invoice is issued **by a company** (`issued_by_company_id`, The Tidy Team by default in the app) and billed to **a client or a company** (exactly one of `client_id` and `bill_to_company_id`, check constraint `invoices_bill_to_one`). An invoice can cover zero, one or many cleaning jobs via the `invoice_cleaning_jobs` join table (`invoices.cleaning_job_id` was removed in migration `0079`).
```

Find:
```markdown
| `save_invoice(...)`                                                  | Creates a draft (number `PREFIX-YYYYMMDD-NN`) or replaces a draft's dates, notes, terms and conditions and lines; compare-and-set on `updated_at` |
```
Replace with:
```markdown
| `save_invoice(...)`                                                  | Creates a draft (number `PREFIX-YYYYMMDD-NN`) or replaces a draft's dates, notes, terms and conditions, lines and optional `cleaning_job_ids`; compare-and-set on `updated_at` |
```

Find:
```markdown
| `get_invoices(...)`                                                  | One page of the list: search, status filter, sort, page; voided invoices hidden unless asked                                                      |
```
Replace with:
```markdown
| `get_invoices(...)`                                                  | One page of the list: search, status filter, sort, page; voided invoices hidden unless asked                                                      |
| `get_invoices_for_cleaning_jobs(...)`                                | Non-void (or all) invoices linked to any of the given cleaning job IDs, deduplicated per invoice                                                  |
```

Find:
```markdown
A **Done** cleaning job offers **Invoice** in place of Edit (for a user who may create invoices). The link opens `/invoices/create` with the issuing company, the billed client and one line (the job's notes, or its cleaning-type names, and its rate) in the URL (`invoiceCreateUrl`; the reading and writing helpers live in `src/shared/invoice-prefill/`). The Create page turns them into the form's initial values (`invoicePrefill`) and still fills the default note and terms, so the user only checks and saves. The invoice is saved without `cleaning_job_id`; a client-billed page prints the address and contact of the client's most recent job ([0018](0018-Invoice-Templates.md)).
```
Replace with:
```markdown
A **Done** cleaning job offers **Invoice** in place of Edit on the Cleaning Jobs list and Show page, Cleaning Jobs supports multi-select bulk invoicing on Done jobs within the same company, and the Clients list offers **Create invoice** for a client's Done jobs (for users who may create invoices). Each entry point runs the shared existing-invoice checker (`src/shared/invoice-check/`) against `get_invoices_for_cleaning_jobs`: if no active (non-Void) invoice exists, it navigates to `/invoices/create`; if matching invoices exist, a modal lists them. When all matches are **Draft**, the modal warns that continuing creates a single invoice for the selected cleaning job(s) and discards (voids) the existing draft(s) atomically in `save_invoice` (`p_replace_draft_invoice_ids`) once saved; when any match is already **Sent** or **Paid**, the modal blocks creation until the user removes those job(s) from the selection or voids the sent invoice first. The link carries the issuing company, the billed client, line item(s), the job ID(s) (`jobs`), and any draft IDs to supersede (`replaceDrafts`) in the URL (`src/shared/invoice-prefill/`). Create and Edit (`InvoiceForm`) allow editing linked `cleaning_job_ids`, `save_invoice` stores them in `invoice_cleaning_jobs`, and `InvoiceShow` displays them as links. A client-billed rendered page prints the address and contact of the linked job when present, else the client's most recent job ([0018](0018-Invoice-Templates.md)).
```

#### Step 14. Final formatting check and full verification gate

Run:
```bash
pnpm format:check
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm test:all
```
(If `pnpm format:check` reports formatting differences in files you created or edited, run `pnpm exec prettier --write <only-those-files>` — never reformat untouched files.)

**Expect:** `format:check`, env-free `vitest run`, and `pnpm test:all` (lint, typecheck, vitest, pgTAP, Deno fn tests, Playwright e2e) all pass with exit 0.

---

## Rollback

- **Database:** Write a follow-up migration reversing `0079_invoice_cleaning_jobs.sql` (re-add `invoices.cleaning_job_id`, restore `invoices_check_links` and 11-arg `save_invoice`, drop `get_invoices_for_cleaning_jobs` and `invoice_cleaning_jobs`), or `git checkout -- supabase/migrations/0079_invoice_cleaning_jobs.sql` followed by `pnpm db:reset` on local dev.
- **App / Functions:** `git revert` the commits in reverse order.

## Conventional commits

- **Branch:** `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-Invoices`
- **PR title:** `feat(web): check existing invoices and link jobs via join table`

1. `feat(db): replace cleaning_job_id with invoice_cleaning_jobs table`
   - Files: `supabase/migrations/0079_invoice_cleaning_jobs.sql`, `supabase/functions/render-invoice/index.ts`, `src/types/database.types.ts`
   - Footer: `Refs: T3C-F80`
2. `test(db): add pgTAP tests for invoice_cleaning_jobs and lookup rpc`
   - Files: `supabase/tests/database/invoices.test.sql`, `supabase/tests/database/invoice_cleaning_jobs.test.sql`, `src/features/invoices/pages/InvoiceShow.test.tsx`, `src/features/invoices/pages/InvoiceEdit.test.tsx`, `src/features/invoices/utils/invoiceToFormValues.test.ts`
   - Footer: `Refs: T3C-F80`
3. `feat(web): add shared invoice checker and multi-job prefill`
   - Files: `src/shared/invoice-check/*`, `src/features/invoices/utils/invoiceStatus.ts`, `src/features/invoices/utils/invoiceFormat.ts`, `src/shared/invoice-prefill/invoicePrefill.ts`, `src/shared/invoice-prefill/invoicePrefill.test.ts`
   - Footer: `Refs: T3C-F80`
4. `feat(web): show and edit linked cleaning jobs on invoices`
   - Files: `src/features/invoices/` (updated `fetchInvoice`, `saveInvoice`, `invoiceForm`, `invoicePrefill`, `invoiceToFormValues`, `invoiceKeys`, `InvoiceForm`, `InvoiceCreate`, `InvoiceShow`, `InvoiceCreate.test`, `InvoiceEdit.test`, and new `fetchInvoiceJobOptions` + `useInvoiceJobOptions` + tests)
   - Footer: `Refs: T3C-F80`
5. `feat(web): check existing invoices across jobs list, show, and clients`
   - Files: `src/features/cleaning-jobs/utils/invoiceCreateUrl.ts`, `src/features/cleaning-jobs/utils/invoiceCreateUrl.test.ts`, `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`, `src/features/clients/api/fetchDoneJobsForClient.ts`, `src/features/clients/api/fetchDoneJobsForClient.test.ts`, `src/features/clients/pages/ClientList.tsx`, `src/features/clients/pages/ClientList.test.tsx`
   - Footer: `Refs: T3C-F80`
6. `docs(agents): document invoice_cleaning_jobs and invoice-check`
   - Files: `AGENTS.md`, `docs/architecture/0022-Invoices.md`
   - Footer: `Refs: T3C-F80`

---

## Post-Implementation UI/UX & Layout Refinements (Implemented 2026-12-17)

1. **Database UI helpers (`supabase/migrations/0080_invoices_ui_helpers.sql`):**
   - Extended `get_invoices_for_cleaning_jobs` with `total_job_count integer` so `ExistingInvoicesModal` warns when voiding a Draft invoice would leave additional jobs outside the current selection uninvoiced.
   - Extended `get_cleaning_jobs` with `p_uninvoiced_only boolean default false` for server-side uninvoiced filtering.
2. **pgTAP test fixes (`supabase/tests/database/invoice_cleaning_jobs.test.sql`):**
   - Used a non-colliding `property_types` name (`'Test House'`) and pointed the User RLS insert denial check at Draft invoice `'TC-20261204-01'` (so RLS `42501` fires before the non-draft trigger `23001`).
3. **Shared checker & prefill (`src/shared/invoice-check/`, `src/shared/invoice-prefill/`):**
   - `ExistingInvoicesModal`: added **`Exclude Sent/Paid jobs & continue (N remaining)`** when uninvoiced/Draft jobs remain, **`Edit existing draft`** for single Draft matches, **Void draft(s) & continue** wording, outside-job warnings on Drafts, stacked cleaning job labels with client names, and `target="_blank"` on invoice links.
   - `useInvoiceCreationCheck`: added `buildUrlForJobIds` support for excluding Sent/Paid jobs and carried `replaceDraftNumbers` in the URL for `InvoiceForm`.
   - `buildCreateInvoiceUrlFromJobs`: passes `billTo=company` whenever selected jobs span multiple clients (both subcontractor and non-subcontractor companies).
4. **Clients Done Jobs picker (`src/features/clients/components/ClientDoneJobsModal.tsx` + `ClientList.tsx`):**
   - Replaced blind multi-job checking with `ClientDoneJobsModal`, pre-selecting uninvoiced Done jobs, disabling `Sent`/`Paid` jobs with tooltips and invoice links, and offering **Create blank invoice**.
5. **Invoices form & show (`src/features/invoices/`):**
   - Scoped `fetchInvoiceJobOptions` to `Done` jobs and `billToCompanyId` (`clients.company_id`), attached existing invoice status, disabled locked options, and cleared `cleaning_job_ids` when Bill-To changes.
   - Added `<Select optionRender>`, **Sync items from selected jobs**, `Form.List` column headers (`Description`, `Qty`, `Unit price`), and draft invoice numbers in `InvoiceForm`'s alert.
   - Sorted linked jobs chronologically on `InvoiceShow`, showed job notes on client-billed invoices, and collapsed lists > 5 jobs behind **Show all N jobs**.
6. **Cleaning Jobs list, filter bar, show & layout (`src/features/cleaning-jobs/`, `src/index.css`):**
   - Added **Uninvoiced only** filter (`?uninvoiced=1`) in `CleaningJobFilterBar` / `filterChips` / `cleaningJobUrlQuery`.
   - Surfaced `Sent`/`Paid` invoice status links on Done rows in `CleaningJobList`, disabled locked checkboxes with `<Tooltip>` reasons, guarded mixed-company Select-All, froze the checkbox column (`fixed: true`), and upgraded the bulk bar to a summary `<Alert>` (`N selected · Company · Client(s) · Total`) with consistent `10px 14px` padding.
   - Added linked **Invoices** and **View invoice** header button to `CleaningJobShow`.
   - Updated `src/index.css` to override Refine `ThemedLayout`'s inline `24px` padding (`8px 16px 12px` matching `AppHeader`, `16px` header-to-filter gap, `8px 0 0` pagination margin), changed `.app-content` to `overflow-x: clip`, hid right-side vertical scrollbars (`scrollbar-width: none` / `::-webkit-scrollbar { display: none; }` on `html, body, .app-content .ant-table-body`), and adjusted `TABLE_CHROME_PX` (`96` in `CleaningJobList.tsx`, `148` in `ClientList.tsx`).
