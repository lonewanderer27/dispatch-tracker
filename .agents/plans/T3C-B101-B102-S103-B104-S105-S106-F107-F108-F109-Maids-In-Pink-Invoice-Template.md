# T3C-B101-B102-S103-B104-S105-S106-F107-F108-F109 Base invoice fields (service details, hours, tip), company billing name, and Maids in Pink template

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every new file below is given in full and every edit as an exact find and replace: copy them byte for byte. Note any pre-existing changes in `git status --short` (for example `package.json`, `deno.lock`, or untracked plans) and never stage or overwrite them.

## Why

The base invoice model (`invoices`, `invoice_lines`, `price_invoice_lines`, `save_invoice`, `render-invoice`, `InvoiceForm`, and `InvoiceShow`) currently only stores a single `description`, `quantity`, and `unit_price` per line, with no per-line service date, customer name, or service address, no stored total manpower hours, and no optional tip. Additionally, `company_billing_details` has no optional `name` field for a company's legal/billing name (e.g. `Dally Summers`).

By adding first-class support for these fields across the **base invoice** and **company billing details**:

- every invoice can capture per-line `service_date`, `customer_name`, and `service_address`, invoice-level `total_hours` (sum of line hours/quantities), and an optional non-taxable `tip` (`Subtotal + GST + Tip = Total`);
- `company_billing_details` supports an optional `name` field (editable on Company Create/Edit and seeded for The Tidy Team as `Dally Summers`);
- the general Tidy Team invoice templates (`classic`, `modern`, `two-tone`, `bold-header`) show `companies.name` bold as the issuer heading with the optional `company_billing_details.name` below it in regular text (empty and hidden when unset, no fallback) and support the optional `Tip` row (hidden when `$0`);
- the Maids in Pink partner template (`tidy-team-to-maids-in-pink.html`) keeps `companies.name` (`The Tidy Team`) rather than `company_billing_details.name`, and uses the new base invoice fields to show `Date / Customer` (date on line 1, client name on line 2), `Service Address`, `Hours` (removing `Description` and `Qty`), `Invoice date` and `Due date` on the left (`Billed To`) side, `Total Manpower Hours`, optional `Tip`, and default Payment Terms `"Payment is due upon receipt. Please reference invoice <Invoice ID> with payment."` (`"Assigned on save"` on unsaved drafts). The seeded Sent invoice billed to Maids in Pink uses that billed-to template.

## Facts (verified 2026-12-22)

1. Latest migration is `supabase/migrations/0088_require_cleaner_hours.sql`; latest seed is `supabase/seeds/25_cleaners_hours.sql`.
2. `supabase/migrations/0056_invoices.sql:13` created `invoices.data jsonb not null default '{}'::jsonb`; `docs/architecture/0022-Invoices.md:43` documents that `invoices.data` (the old JSON answers) is no longer used by new code after `0078_invoices_billing.sql` replaced it with typed columns and `invoice_lines`.
3. `supabase/migrations/0078_invoices_billing.sql`:
   - `invoices` has `gst_percent`, `subtotal`, `gst_amount`, `total` (lines 31–34).
   - `invoice_lines` has `id`, `invoice_id`, `position`, `description text not null`, `quantity numeric(10, 2) not null`, `unit_price numeric(12, 2) not null` (lines 199–208).
   - `price_invoice_lines(p_lines jsonb, p_company_id uuid)` returns `{ gst_percent, subtotal, gst_amount, total, lines }` (lines 324–371).
4. `supabase/migrations/0079_invoice_cleaning_jobs.sql:109-235` defines `save_invoice(p_invoice_id, p_expected_updated_at, p_issued_by_company_id, p_client_id, p_bill_to_company_id, p_invoice_template_id, p_invoice_date, p_due_date, p_notes, p_lines, p_terms_and_conditions default null, p_cleaning_job_ids uuid[] default null, p_replace_draft_invoice_ids uuid[] default null)`.
5. `supabase/migrations/0068_company_billing_details.sql` defines `company_billing_details` (`company_id, invoice_email, gst_percent, address_line_1, address_line_2, city, province_state, postal_code, country_code`). `0071_save_company_billing_details.sql` defines `save_company_billing_details(p_company_id, p_invoice_email, p_gst_percent, p_address_line_1, p_address_line_2, p_city, p_province_state, p_postal_code, p_country_code)`. `0083_company_subcontractors.sql:248-346` defines the latest `save_company(...)` (17 arguments).
6. `supabase/seeds/22_company_billing_details.sql` seeds `company_billing_details` for The Tidy Team (`b0000000-...-0001`, billing `name` `Dally Summers`), Maids in Pink (`...0003`), and Diamond MIP (`...0004`); `supabase/seeds/23_invoices.sql` inserts 4 demo invoices (`f1000000-...-0001` through `0004`) and their lines, linking each invoice to the classic template whose `company_billed_to_id` matches its bill-to company (invoice 02, billed to Maids in Pink, uses template `21000000-...-0005`). `supabase/config.jsonc` orders `24_invoice_template_styles.sql` before `23_invoices.sql` so that billed-to row exists first.
7. `supabase/seeds/invoice_templates/tidy-team-to-maids-in-pink.html` (465 lines) is copied into `supabase/seeds/24_invoice_template_styles.sql` alongside `tidy-team-classic.html`, `tidy-team-modern.html`, `tidy-team-two-tone.html`, and `tidy-team-bold-header.html`; the four general templates show `{{company_name}}` bold and the optional `{{company_billing_name}}` below in regular text, while the Maids in Pink template uses `{{company_name}}` only.
8. `supabase/functions/render-invoice/view.ts` (146 lines) defines `RenderLine`, `RenderInput`, `buildView`.
9. `supabase/functions/render-invoice/index.ts` (375 lines) defines `billingDetails` (lines 65–85), `loadSaved` (lines 162–216), and `loadDraft` (lines 257–331).
10. `supabase/functions/render-invoice/templates.test.ts` defines `rowCount(html)` counting `<tr>` rows inside `<tbody>`, tests `tidy-team-to-maids-in-pink.html` for the MIP columns, tip, total hours and fallback, checks `24_invoice_template_styles.sql` matches the five `supabase/seeds/invoice_templates/tidy-team-*.html` files byte for byte, and checks each general variant shows `{{company_name}}` bold above the optional `{{company_billing_name}}` (hidden when unset).
11. `supabase/tests/database/invoices.test.sql` has `select plan(89);` (line 5) and checks `price_invoice_lines(...) - 'lines'` against `'{"gst_percent": 5.00, "subtotal": 250.50, "gst_amount": 12.53, "total": 263.03}'::jsonb` (lines 139–143).
12. `supabase/tests/database/invoice_templates_seed.test.sql` has `select plan(19);`, checks the 4 general Tidy Team templates for `{{company_name}}`, `{{company_billing_name}}`, and line-table placeholders, and checks the Maids in Pink billed-to template omits `{{company_billing_name}}` and uses the MIP columns, tip, and total hours.
13. `supabase/tests/database/company_billing_details.test.sql` has `select plan(23);`; `company_billing_details_seed.test.sql` has `select plan(9);` (seeded billing name `Dally Summers`); `invoices_seed.test.sql` has `select plan(9);` (seeded invoice 02 uses the Maids in Pink billed-to template); `save_company.test.sql` has `select plan(23);`.
14. `src/features/companies/utils/billingForm.ts` (37 lines), `src/features/companies/components/BillingDetailsFields.tsx` (90 lines), and `src/features/companies/api/saveCompany.ts` (51 lines) manage company billing fields.
15. `src/shared/time-zone/timeZone.ts` (29 lines) exports `DEFAULT_TIME_ZONE`, `deviceTimeZone`, `listTimeZones`, `formatSchedule`.
16. `src/shared/invoice-prefill/invoicePrefill.ts` (256 lines) exports `InvoicePrefillLine`, `InvoiceJobPrefillSource`, `buildInvoicePrefillParams`, `parseInvoicePrefill`, `buildCreateInvoiceUrlFromJobs`, `buildCreateInvoiceUrlForClient`.
17. `src/features/invoices/api/renderInvoice.ts` (52 lines), `src/features/invoices/api/saveInvoice.ts` (60 lines), `src/features/invoices/api/fetchInvoice.ts` (51 lines), `src/features/invoices/api/fetchInvoiceJobOptions.ts` (129 lines).
18. `src/features/invoices/utils/invoiceForm.ts` (144 lines), `src/features/invoices/utils/invoicePrefill.ts` (33 lines), `src/features/invoices/utils/invoiceToFormValues.ts` (26 lines).
19. `src/features/invoices/components/InvoiceForm.tsx` (783 lines) renders the invoice form (`Form.List name="lines"`, `Notes`, `Terms and conditions`, `syncItemsFromJobs`).
20. `src/features/invoices/pages/InvoiceShow.tsx` (215 lines) displays invoice metadata and the rendered iframe.
21. `e2e/invoices.spec.ts` tests previewing Client vs Maids in Pink templates (bold `The Tidy Team` above `Dally Summers` on general templates, no billing name on Maids in Pink), saving a Maids in Pink draft, viewing `InvoiceShow` with the Maids in Pink template, and voiding it.

## Decisions already made (do not reopen)

- **Drop unused `invoices.data` and extend typed base invoice columns:** `invoices.data` (`jsonb`) is an unused legacy column from `0056_invoices.sql` (`0022-Invoices.md`), so migration `0089` drops it. All new fields live as typed columns on `invoices` (`tip`, `total_hours`) and `invoice_lines` (`service_date`, `customer_name`, `service_address`, with `description` nullable), priced and validated in `price_invoice_lines` / `save_invoice`, and exposed to every template via `render-invoice`'s `buildView`.
- **Per-line fields in database & form (all invoices):** Add `service_date date`, `customer_name text`, `service_address text` to `invoice_lines`, and allow `description` to be nullable as long as at least one of `description`, `service_date`, `customer_name`, or `service_address` is non-empty. `quantity` stores the numeric `Hours` / `Qty` value (`> 0`). All per-line fields and `Tip (optional)` are available on all invoices in `InvoiceForm`.
- **Optional tip:** Non-taxable gratuity added **after** GST (`Subtotal + GST + Tip = Total Due`), stored in `invoices.tip numeric(12, 2) not null default 0 check (tip >= 0)`. Hidden from the rendered invoice when `tip <= 0` (`{{#tip}}...{{/tip}}`). Supported in all five Tidy Team templates (`tidy-team-classic.html`, `tidy-team-modern.html`, `tidy-team-two-tone.html`, `tidy-team-bold-header.html`, and `tidy-team-to-maids-in-pink.html`).
- **Total manpower hours:** Computed in `price_invoice_lines` as the sum of `Hours` (`quantity`) across all invoice lines and stored on `invoices.total_hours`. Exposed as `{{total_hours}}` in `buildView`, displayed as `Total Manpower Hours` in `tidy-team-to-maids-in-pink.html`, and shown on `InvoiceShow`.
- **Maids in Pink template (`tidy-team-to-maids-in-pink.html`):** Line-item columns are `Date / Customer | Service Address | Hours | Rate | Amount` (`Hours × Rate = Amount`), replacing `Description` and `Qty`. Inside `Date / Customer`, `service_date` is rendered on line 1 and `customer_name` on line 2; when both are empty, `{{description}}` is shown as a fallback so legacy or description-only lines still render cleanly. Invoice date and due date (`<div class="meta">`) sit on the left (`Billed To :`) side under the billed party's details.
- **Default Terms & Conditions on Maids in Pink:** Keep `terms_and_conditions` blank in `InvoiceForm` when the Maids in Pink billed-to template is selected; `tidy-team-to-maids-in-pink.html`'s `{{^terms_and_conditions}}` fallback renders `"Payment is due upon receipt. Please reference invoice <Invoice ID> with payment."`, showing `"Assigned on save"` in place of `<Invoice ID>` on unsaved drafts.
- **Company billing name (`company_billing_details.name`):** Add optional `name text` (non-blank when set) to `company_billing_details`, editable as `Billing name` in `BillingDetailsFields` (`CompanyCreate` / `CompanyEdit`) and saved via `save_company` / `save_company_billing_details`. Seed The Tidy Team (`b0000000-...-0001`) with `'Dally Summers'` (`Maids in Pink` and `Diamond MIP` stay `null`). Expose `{{company_billing_name}}` in `render-invoice` as `input.issuer.billingName?.trim() || ''` (no fallback to `companies.name`; empty when unset). In the four general Tidy Team templates (`tidy-team-classic.html`, `tidy-team-modern.html`, `tidy-team-two-tone.html`, `tidy-team-bold-header.html`) show `{{company_name}}` bold as the issuer heading (class `sender`) and, below it in regular text as a From detail, `{{#company_billing_name}}<p>{{company_billing_name}}</p>{{/company_billing_name}}` (hidden when unset); `tidy-team-modern.html` also uses `{{company_name}}` in its From `.name`. Keep `{{company_name}}` only in `tidy-team-to-maids-in-pink.html` so it does not display `company_billing_details.name`.
- **Seeded invoice uses the Maids in Pink billed-to template:** Order `supabase/seeds/24_invoice_template_styles.sql` before `supabase/seeds/23_invoices.sql` in `supabase/config.jsonc`, and match each seeded invoice to the classic template whose `company_billed_to_id` matches its bill-to company (`is not distinct from`), so invoice 02 (billed to Maids in Pink) uses template `21000000-...-0005` rather than the general classic template.
- **Job prefill:** Prefilling from Done cleaning jobs (`CleaningJobList`, `CleaningJobShow`, `ClientList` / `fetchDoneJobsForClient`, and `fetchInvoiceJobOptions` / `syncItemsFromJobs`) fills `serviceDate` (in the user's preferred time zone), `customerName`, `serviceAddress`, and `description`, while keeping `quantity: 1` and `unit_price: job.rate` because `cleaning_jobs.rate` is the total job rate rather than an hourly rate.

### Open questions (do not block)

- **Hosted (UAT / prod) templates:** `supabase/seeds/` only runs locally (`pnpm db:reset`). Once Finance approves, update the unlocked `company_billed_to_id = <Maids in Pink>` and general Tidy Team template rows in UAT/prod via SQL or Studio.
- **Visual fine-tuning against the Maids in Pink PDF:** The user's attachment arrived as a PDF file icon rather than rendered pages; if column widths or spacing need visual adjustment once compared with the PDF, tweak CSS in `tidy-team-to-maids-in-pink.html` and re-sync `24_invoice_template_styles.sql`.

## Out of scope

- Modifying `maids-in-pink.html` or `diamond-mip.html`.
- Adding an in-app invoice template HTML editor UI.
- Changing `cleaning_jobs.rate` from a total job rate to an hourly rate.

## Steps

### Phase 1: Database migration, seed backfill, and pgTAP tests

#### Step 0. Branch and preconditions

```bash
git checkout -b feat/T3C-B101-B102-S103-B104-S105-S106-F107-F108-F109-maids-in-pink-invoice-template
ls supabase/migrations/0088_require_cleaner_hours.sql supabase/seeds/23_invoices.sql supabase/seeds/24_invoice_template_styles.sql
docker ps --format '{{.Names}}' | grep supabase_db_dispatch-tracker
deno --version | head -n 1
git status --short
```

**Expect:**
- switched to new branch `feat/T3C-B101-B102-S103-B104-S105-S106-F107-F108-F109-maids-in-pink-invoice-template`
- all three paths exist
- `supabase_db_dispatch-tracker` is running (if not, run `pnpm db:start` and re-check)
- line starting with `deno 2.`
- note any pre-existing dirty files in `git status --short` (`package.json`, `deno.lock`, etc.) and do not touch or stage them.

**Otherwise stop and report.**

#### Step 1. Create migration `supabase/migrations/0089_invoice_line_details_and_tip.sql`

Create `supabase/migrations/0089_invoice_line_details_and_tip.sql` with exact content:

```sql
-- 0089_invoice_line_details_and_tip: per-line service_date, customer_name, service_address, plus
-- non-taxable invoice tip, total_hours (sum of line quantities/hours), and dropping unused invoices.data.

-- 1. Optional tip and total_hours on invoices, and drop the unused legacy data jsonb column.
alter table public.invoices
  add column tip         numeric(12, 2) not null default 0 check (tip >= 0),
  add column total_hours numeric(10, 2) not null default 0 check (total_hours >= 0),
  drop column if exists data;

-- Backfill total_hours on existing invoices (trigger temporarily off to keep edit-freeze intact).
alter table public.invoices disable trigger user;
update public.invoices i
   set total_hours = coalesce(
     (select sum(l.quantity) from public.invoice_lines l where l.invoice_id = i.id),
     0
   );
alter table public.invoices enable trigger user;

-- 2. Optional per-line Date / Customer / Service Address and nullable description.
alter table public.invoice_lines
  alter column description drop not null,
  drop constraint if exists invoice_lines_description_check,
  add column service_date    date,
  add column customer_name   text,
  add column service_address text;

alter table public.invoice_lines
  add constraint invoice_lines_description_not_blank
    check (description is null or char_length(trim(description)) > 0),
  add constraint invoice_lines_customer_name_not_blank
    check (customer_name is null or char_length(trim(customer_name)) > 0),
  add constraint invoice_lines_service_address_not_blank
    check (service_address is null or char_length(trim(service_address)) > 0),
  add constraint invoice_lines_has_identity
    check (
      description is not null
      or service_date is not null
      or customer_name is not null
      or service_address is not null
    );

-- 3. price_invoice_lines gains p_tip (added after GST) and returns tip, total_hours, and line details.
drop function if exists public.price_invoice_lines(jsonb, uuid);

create function public.price_invoice_lines(
  p_lines      jsonb,
  p_company_id uuid,
  p_tip        numeric default 0
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_gst         numeric(5, 2);
  v_subtotal    numeric(12, 2);
  v_gst_amount  numeric(12, 2);
  v_tip         numeric(12, 2);
  v_total_hours numeric(10, 2);
  v_lines       jsonb;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'An invoice needs at least one line' using errcode = '22023';
  end if;
  if p_tip is not null and round(p_tip, 2) < 0 then
    raise exception 'Tip must be 0 or more' using errcode = '22023';
  end if;
  if exists (
    select 1
      from jsonb_to_recordset(p_lines) as l(
        description text,
        service_date text,
        customer_name text,
        service_address text,
        quantity numeric,
        unit_price numeric
      )
     where (
         nullif(trim(coalesce(l.description, '')), '') is null
         and nullif(trim(coalesce(l.service_date, '')), '') is null
         and nullif(trim(coalesce(l.customer_name, '')), '') is null
         and nullif(trim(coalesce(l.service_address, '')), '') is null
       )
        or l.quantity is null or round(l.quantity, 2) <= 0
        or l.unit_price is null or round(l.unit_price, 2) < 0
  ) then
    raise exception 'Every line needs a description or service detail, hours/quantity above 0 and a price of 0 or more' using errcode = '22023';
  end if;

  select gst_percent into v_gst from public.company_billing_details where company_id = p_company_id;
  if v_gst is null then
    raise exception 'The issuing company has no GST rate set' using errcode = '22023';
  end if;

  select
    coalesce(jsonb_agg(jsonb_build_object(
      'position', l.ord,
      'description', nullif(trim(coalesce(l.description, '')), ''),
      'service_date', nullif(trim(coalesce(l.service_date, '')), '')::date,
      'customer_name', nullif(trim(coalesce(l.customer_name, '')), ''),
      'service_address', nullif(trim(coalesce(l.service_address, '')), ''),
      'quantity', round(l.quantity, 2),
      'unit_price', round(l.unit_price, 2),
      'amount', round(round(l.quantity, 2) * round(l.unit_price, 2), 2)
    ) order by l.ord), '[]'::jsonb),
    coalesce(sum(round(round(l.quantity, 2) * round(l.unit_price, 2), 2)), 0),
    coalesce(sum(round(l.quantity, 2)), 0)
  into v_lines, v_subtotal, v_total_hours
  from rows from (
    jsonb_to_recordset(p_lines) as (
      description text,
      service_date text,
      customer_name text,
      service_address text,
      quantity numeric,
      unit_price numeric
    )
  ) with ordinality as l(description, service_date, customer_name, service_address, quantity, unit_price, ord);

  v_gst_amount := round(v_subtotal * v_gst / 100, 2);
  v_tip := round(coalesce(p_tip, 0), 2);

  return jsonb_build_object(
    'gst_percent', v_gst,
    'subtotal', v_subtotal,
    'gst_amount', v_gst_amount,
    'tip', v_tip,
    'total', v_subtotal + v_gst_amount + v_tip,
    'total_hours', v_total_hours,
    'lines', v_lines
  );
end;
$$;

revoke execute on function public.price_invoice_lines(jsonb, uuid, numeric) from public, anon;
grant  execute on function public.price_invoice_lines(jsonb, uuid, numeric) to authenticated;

-- 4. save_invoice gains p_tip numeric default 0 and stores tip, total_hours, and line details.
drop function if exists public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[]);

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
  p_replace_draft_invoice_ids uuid[] default null,
  p_tip                       numeric default 0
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

  v_priced := public.price_invoice_lines(p_lines, p_issued_by_company_id, p_tip);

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
      invoice_date, due_date, notes, terms_and_conditions, gst_percent, subtotal, gst_amount, tip,
      total, total_hours
    ) values (
      p_issued_by_company_id, p_client_id, p_bill_to_company_id, p_invoice_template_id, v_number,
      p_invoice_date, p_due_date, nullif(trim(p_notes), ''),
      nullif(trim(p_terms_and_conditions), ''),
      (v_priced ->> 'gst_percent')::numeric, (v_priced ->> 'subtotal')::numeric,
      (v_priced ->> 'gst_amount')::numeric, (v_priced ->> 'tip')::numeric,
      (v_priced ->> 'total')::numeric, (v_priced ->> 'total_hours')::numeric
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
           tip = (v_priced ->> 'tip')::numeric,
           total = (v_priced ->> 'total')::numeric,
           total_hours = (v_priced ->> 'total_hours')::numeric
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

  insert into public.invoice_lines (
    invoice_id, position, description, service_date, customer_name, service_address, quantity,
    unit_price
  )
  select
    v_id,
    (l ->> 'position')::integer,
    l ->> 'description',
    nullif(l ->> 'service_date', '')::date,
    l ->> 'customer_name',
    l ->> 'service_address',
    (l ->> 'quantity')::numeric,
    (l ->> 'unit_price')::numeric
    from jsonb_array_elements(v_priced -> 'lines') as l;

  return v_id;
end;
$$;

revoke execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[], numeric) from public, anon;
grant  execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[], numeric) to authenticated;
```

#### Step 1b. Create migration `supabase/migrations/0090_company_billing_details_name.sql`

Create `supabase/migrations/0090_company_billing_details_name.sql` with exact content:

```sql
-- 0090_company_billing_details_name: add optional billing name to company_billing_details and
-- expose it on save_company_billing_details and save_company.

alter table public.company_billing_details
  add column name text
    constraint company_billing_details_name_not_blank
    check (char_length(trim(name)) > 0);

drop function if exists public.save_company_billing_details(
  uuid, text, numeric, text, text, text, text, text, text
);

create function public.save_company_billing_details(
  p_company_id     uuid,
  p_invoice_email  text default null,
  p_gst_percent    numeric default null,
  p_address_line_1 text default null,
  p_address_line_2 text default null,
  p_city           text default null,
  p_province_state text default null,
  p_postal_code    text default null,
  p_country_code   text default null,
  p_name           text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('company_billing_details', 'update') then
    raise exception 'You do not have permission to change billing details' using errcode = '42501';
  end if;

  if p_company_id is null then
    raise exception 'A company is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_invoice_email), '') is null then
    raise exception 'An invoice email is required' using errcode = '22004';
  end if;
  if p_gst_percent is null then
    raise exception 'A GST percent is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_address_line_1), '') is null then
    raise exception 'Address line 1 is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_city), '') is null then
    raise exception 'City is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_province_state), '') is null then
    raise exception 'Province or state is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_postal_code), '') is null then
    raise exception 'Postal code is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_country_code), '') is null then
    raise exception 'Country code is required' using errcode = '22004';
  end if;

  update public.company_billing_details
     set name           = nullif(btrim(p_name), ''),
         invoice_email  = btrim(p_invoice_email),
         gst_percent    = p_gst_percent,
         address_line_1 = btrim(p_address_line_1),
         address_line_2 = nullif(btrim(p_address_line_2), ''),
         city           = btrim(p_city),
         province_state = btrim(p_province_state),
         postal_code    = btrim(p_postal_code),
         country_code   = btrim(p_country_code)
   where company_id = p_company_id;

  if not found then
    raise exception 'That company has no billing details row' using errcode = '23503';
  end if;
end;
$$;

revoke execute on function public.save_company_billing_details(
  uuid, text, numeric, text, text, text, text, text, text, text
) from public, anon;
grant execute on function public.save_company_billing_details(
  uuid, text, numeric, text, text, text, text, text, text, text
) to authenticated;

drop function if exists public.save_company(
  uuid, text, text, uuid[], text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[]
);

create function public.save_company(
  p_company_id              uuid default null,
  p_name                    text default null,
  p_color_motif             text default 'default',
  p_works_for_company_ids   uuid[] default null,
  p_email                   text default null,
  p_contact_no              text default null,
  p_messenger_link          text default null,
  p_whatsapp                text default null,
  p_invoice_email           text default null,
  p_gst_percent             numeric default null,
  p_address_line_1          text default null,
  p_address_line_2          text default null,
  p_city                    text default null,
  p_province_state          text default null,
  p_postal_code             text default null,
  p_country_code            text default null,
  p_subcontractor_ids       uuid[] default null,
  p_billing_name            text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_company_id uuid;
begin
  if nullif(btrim(p_name), '') is null then
    raise exception 'A name is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_email), '') is null then
    raise exception 'An email is required' using errcode = '22004';
  end if;
  if coalesce(cardinality(p_works_for_company_ids), 0) > 0
     and coalesce(cardinality(p_subcontractor_ids), 0) > 0 then
    raise exception 'A company cannot both work for another company and have subcontractors'
      using errcode = '23514';
  end if;

  if p_company_id is null then
    if not public.has_permission('companies', 'create') then
      raise exception 'You do not have permission to add companies' using errcode = '42501';
    end if;

    insert into public.companies (name, color_motif, email, contact_no, messenger_link, whatsapp)
    values (btrim(p_name), p_color_motif, btrim(p_email),
            nullif(btrim(p_contact_no), ''), nullif(btrim(p_messenger_link), ''), nullif(btrim(p_whatsapp), ''))
    returning id into v_company_id;
  else
    if not public.has_permission('companies', 'update') then
      raise exception 'You do not have permission to change companies' using errcode = '42501';
    end if;

    update public.companies
       set name           = btrim(p_name),
           color_motif    = p_color_motif,
           email          = btrim(p_email),
           contact_no     = nullif(btrim(p_contact_no), ''),
           messenger_link = nullif(btrim(p_messenger_link), ''),
           whatsapp       = nullif(btrim(p_whatsapp), '')
     where id = p_company_id;

    if not found then
      raise exception 'That company no longer exists' using errcode = '23503';
    end if;
    v_company_id := p_company_id;
  end if;

  perform public.save_company_billing_details(
    v_company_id,
    p_invoice_email, p_gst_percent,
    p_address_line_1, p_address_line_2, p_city, p_province_state, p_postal_code, p_country_code,
    p_billing_name
  );

  -- Clear empty arrays first so switching roles (parent <-> subcontractor) in one call succeeds.
  if p_works_for_company_ids is not null and cardinality(p_works_for_company_ids) = 0 then
    perform public.assign_works_for_companies(v_company_id, p_works_for_company_ids);
  end if;
  if p_subcontractor_ids is not null and cardinality(p_subcontractor_ids) = 0 then
    perform public.assign_subcontractor_company(v_company_id, p_subcontractor_ids);
  end if;
  if p_works_for_company_ids is not null and cardinality(p_works_for_company_ids) > 0 then
    perform public.assign_works_for_companies(v_company_id, p_works_for_company_ids);
  end if;
  if p_subcontractor_ids is not null and cardinality(p_subcontractor_ids) > 0 then
    perform public.assign_subcontractor_company(v_company_id, p_subcontractor_ids);
  end if;

  return v_company_id;
end;
$$;

revoke execute on function public.save_company(
  uuid, text, text, uuid[], text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[], text
) from public, anon;
grant execute on function public.save_company(
  uuid, text, text, uuid[], text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[], text
) to authenticated;
```

#### Step 2. Update `supabase/seeds/22_company_billing_details.sql`, `supabase/seeds/23_invoices.sql`, and seed order

1. Edit `supabase/seeds/22_company_billing_details.sql`:
- Find (lines 12–31):
```sql
insert into public.company_billing_details (
  company_id, invoice_email, gst_percent,
  address_line_1, address_line_2, city, province_state, postal_code, country_code
) values
  ('b0000000-0000-0000-0000-000000000001', 'accounts@tidyteam.example', 10,
   '100 Sample Avenue NW', 'Suite 200', 'Edmonton', 'AB', 'T5J 0A1', 'CA'),
  ('b0000000-0000-0000-0000-000000000003', 'accounts@maidsinpink.example', 10,
   null, null, null, null, null, null),
  ('b0000000-0000-0000-0000-000000000004', 'accounts@diamondmip.example', 10,
   null, null, null, null, null, null)
on conflict (company_id) do update
  set invoice_email = excluded.invoice_email,
      gst_percent = excluded.gst_percent,
      address_line_1 = excluded.address_line_1,
      address_line_2 = excluded.address_line_2,
      city = excluded.city,
      province_state = excluded.province_state,
      postal_code = excluded.postal_code,
      country_code = excluded.country_code;
```
- Replace with:
```sql
insert into public.company_billing_details (
  company_id, name, invoice_email, gst_percent,
  address_line_1, address_line_2, city, province_state, postal_code, country_code
) values
  ('b0000000-0000-0000-0000-000000000001', 'Dally Summers', 'accounts@tidyteam.example', 10,
   '100 Sample Avenue NW', 'Suite 200', 'Edmonton', 'AB', 'T5J 0A1', 'CA'),
  ('b0000000-0000-0000-0000-000000000003', null, 'accounts@maidsinpink.example', 10,
   null, null, null, null, null, null),
  ('b0000000-0000-0000-0000-000000000004', null, 'accounts@diamondmip.example', 10,
   null, null, null, null, null, null)
on conflict (company_id) do update
  set name = excluded.name,
      invoice_email = excluded.invoice_email,
      gst_percent = excluded.gst_percent,
      address_line_1 = excluded.address_line_1,
      address_line_2 = excluded.address_line_2,
      city = excluded.city,
      province_state = excluded.province_state,
      postal_code = excluded.postal_code,
      country_code = excluded.country_code;
```

2. Edit `supabase/seeds/23_invoices.sql`:

- Find (around lines 12–30):
```sql
insert into public.invoices (
  id, issued_by_company_id, client_id, bill_to_company_id, invoice_template_id, invoice_number,
  invoice_date, due_date, notes, gst_percent, subtotal, gst_amount, total
)
select v.id::uuid, 'b0000000-0000-0000-0000-000000000001', v.client_id::uuid, v.bill_to_company_id::uuid, t.id, v.invoice_number,
       v.invoice_date::date, v.due_date::date, v.notes, 10, v.subtotal, v.gst_amount, v.subtotal + v.gst_amount
from (values
  ('f1000000-0000-0000-0000-000000000001', 'TT-20261201-01', '2026-12-01', '2026-12-15', null,
   'd0000000-0000-0000-0000-000000000001', null, 240.00, 24.00),
  ('f1000000-0000-0000-0000-000000000002', 'TT-20261115-01', '2026-11-15', '2026-11-29', 'Weekly cleans for November.',
   null, 'b0000000-0000-0000-0000-000000000003', 170.00, 17.00),
  ('f1000000-0000-0000-0000-000000000003', 'TT-20261101-01', '2026-11-01', '2026-11-15', 'Thank you for your business.',
   'd0000000-0000-0000-0000-000000000002', null, 650.00, 65.00),
  ('f1000000-0000-0000-0000-000000000004', 'TT-20261020-01', '2026-10-20', null, null,
   'e1000000-0000-0000-0000-000000000002', null, 180.00, 18.00)
) as v(id, invoice_number, invoice_date, due_date, notes, client_id, bill_to_company_id, subtotal, gst_amount)
```
- Replace with:
```sql
insert into public.invoices (
  id, issued_by_company_id, client_id, bill_to_company_id, invoice_template_id, invoice_number,
  invoice_date, due_date, notes, gst_percent, subtotal, gst_amount, total, total_hours
)
select v.id::uuid, 'b0000000-0000-0000-0000-000000000001', v.client_id::uuid, v.bill_to_company_id::uuid, t.id, v.invoice_number,
       v.invoice_date::date, v.due_date::date, v.notes, 10, v.subtotal, v.gst_amount, v.subtotal + v.gst_amount, v.total_hours
from (values
  ('f1000000-0000-0000-0000-000000000001', 'TT-20261201-01', '2026-12-01', '2026-12-15', null,
   'd0000000-0000-0000-0000-000000000001', null, 240.00, 24.00, 2.00),
  ('f1000000-0000-0000-0000-000000000002', 'TT-20261115-01', '2026-11-15', '2026-11-29', 'Weekly cleans for November.',
   null, 'b0000000-0000-0000-0000-000000000003', 170.00, 17.00, 2.00),
  ('f1000000-0000-0000-0000-000000000003', 'TT-20261101-01', '2026-11-01', '2026-11-15', 'Thank you for your business.',
   'd0000000-0000-0000-0000-000000000002', null, 650.00, 65.00, 2.00),
  ('f1000000-0000-0000-0000-000000000004', 'TT-20261020-01', '2026-10-20', null, null,
   'e1000000-0000-0000-0000-000000000002', null, 180.00, 18.00, 1.00)
) as v(id, invoice_number, invoice_date, due_date, notes, client_id, bill_to_company_id, subtotal, gst_amount, total_hours)
join public.invoice_templates t
  on t.company_id = 'b0000000-0000-0000-0000-000000000001'
 and t.company_billed_to_id is not distinct from v.bill_to_company_id::uuid
 and t.variant = 'classic' and t.version = 1 and not t.draft
on conflict (id) do nothing;
```

3. Update `seed.sql_paths` in `supabase/config.jsonc` so `./seeds/24_invoice_template_styles.sql` runs before `./seeds/23_invoices.sql`, and update the `23_invoices.sql` header to require `24_invoice_template_styles.sql` and note that each invoice uses its billed-to company's classic template when one exists.

#### Step 3. Reset local DB and regenerate `src/types/database.types.ts`

```bash
pnpm db:reset
git diff --stat src/types/database.types.ts
```

**Expect:**
- `db:reset` completes with exit code 0 and `src/types/database.types.ts` shows updates (`invoices` drops `data` and gains `tip` and `total_hours`, `invoice_lines` has nullable `description` plus `service_date`, `customer_name`, `service_address`, `price_invoice_lines` has `p_tip`, `save_invoice` has `p_tip`, `company_billing_details` has `name`, `save_company_billing_details` has `p_name`, `save_company` has `p_billing_name`).

#### Step 4. Update `supabase/tests/database/invoices.test.sql` and `supabase/tests/database/invoices_seed.test.sql`

Edit `supabase/tests/database/invoices.test.sql`:

1. Find (line 5):
```sql
select plan(89);
```
Replace with:
```sql
select plan(95);
```

2. Find (lines 139–143):
```sql
select is(
  public.price_invoice_lines('[{"description": "Clean", "quantity": 2, "unit_price": 100}, {"description": "Extra", "quantity": 1, "unit_price": 50.5}]'::jsonb, 'c0000000-0000-0000-0000-000000000001') - 'lines',
  '{"gst_percent": 5.00, "subtotal": 250.50, "gst_amount": 12.53, "total": 263.03}'::jsonb,
  'pricing returns the subtotal, GST and total rounded to cents'
);
```
Replace with:
```sql
select is(
  public.price_invoice_lines('[{"description": "Clean", "quantity": 2, "unit_price": 100}, {"description": "Extra", "quantity": 1, "unit_price": 50.5}]'::jsonb, 'c0000000-0000-0000-0000-000000000001') - 'lines',
  '{"gst_percent": 5.00, "subtotal": 250.50, "gst_amount": 12.53, "tip": 0.00, "total": 263.03, "total_hours": 3.00}'::jsonb,
  'pricing returns the subtotal, GST, tip, total and total_hours rounded to cents'
);
select is(
  public.price_invoice_lines('[{"service_date": "2026-12-01", "customer_name": "Alex", "service_address": "1 Main St", "quantity": 2.5, "unit_price": 30}]'::jsonb, 'c0000000-0000-0000-0000-000000000001', 15.00) - 'lines',
  '{"gst_percent": 5.00, "subtotal": 75.00, "gst_amount": 3.75, "tip": 15.00, "total": 93.75, "total_hours": 2.50}'::jsonb,
  'pricing adds non-taxable tip after GST and sums hours even without description'
);
select throws_ok(
  $$select public.price_invoice_lines('[{"description": "Clean", "quantity": 1, "unit_price": 10}]'::jsonb, 'c0000000-0000-0000-0000-000000000001', -1)$$,
  '22023',
  null,
  'pricing rejects a negative tip'
);
```

3. Find (lines 169–173):
```sql
select is(
  (select (subtotal, gst_percent, gst_amount, total)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(250.50,5.00,12.53,263.03)',
  'the invoice stores the computed totals'
);
```
Replace with:
```sql
select is(
  (select (subtotal, gst_percent, gst_amount, tip, total, total_hours)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(250.50,5.00,12.53,0.00,263.03,3.00)',
  'the invoice stores the computed totals, tip and total_hours'
);
```

4. Find (lines 179–188):
```sql
select lives_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
      '[{"description": "Subcontract", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  'an invoice can bill a company'
);
select is(
  (select invoice_number from public.invoices where bill_to_company_id = 'c0000000-0000-0000-0000-000000000002'),
  'TC-20261201-02',
  'the second invoice of the day is number 02'
);
```
Replace with:
```sql
select lives_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
      '[{"service_date": "2026-11-30", "customer_name": "Alex Client", "service_address": "10 Main St", "quantity": 4.5, "unit_price": 30}]'::jsonb,
      null, null, null, 25.00)$$,
  'an invoice can bill a company with line details and an optional tip'
);
select is(
  (select invoice_number from public.invoices where bill_to_company_id = 'c0000000-0000-0000-0000-000000000002'),
  'TC-20261201-02',
  'the second invoice of the day is number 02'
);
select is(
  (select (subtotal, gst_amount, tip, total, total_hours)::text from public.invoices where invoice_number = 'TC-20261201-02'),
  '(135.00,6.75,25.00,166.75,4.50)',
  'save_invoice stores tip, total with tip, and total_hours'
);
select is(
  (select (description, service_date, customer_name, service_address, quantity)::text
     from public.invoice_lines
    where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-02')),
  '(,2026-11-30,"Alex Client","10 Main St",4.50)',
  'save_invoice stores per-line service_date, customer_name, service_address and hours'
);
```

5. Find (lines 450–455):
```sql
select lives_ok(
  $$insert into public.invoices (id, issued_by_company_id, client_id, invoice_template_id, invoice_number)
    values ('c9000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-01')$$,
  'a draft invoice can be inserted directly'
);
```
Replace with:
```sql
select ok(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'invoices' and column_name = 'data'
  ),
  'invoices no longer has the unused data column'
);
select lives_ok(
  $$insert into public.invoices (id, issued_by_company_id, client_id, invoice_template_id, invoice_number)
    values ('c9000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-01')$$,
  'a draft invoice can be inserted directly'
);
select throws_ok(
  $$insert into public.invoice_lines (invoice_id, position, quantity, unit_price) values ('c9000000-0000-0000-0000-000000000001', 2, 1, 10)$$,
  '23514',
  null,
  'an invoice line without description or service details is rejected'
);
```

Also edit `supabase/tests/database/invoices_seed.test.sql`:
- Find (lines 5, 31–35):
```sql
select plan(7);
```
Replace with:
```sql
select plan(9);
```
- Find (lines 31–36):
```sql
select is(
  (select count(*) from public.invoices i where i.id::text like 'f1000000-%'
     and (i.gst_amount <> round(i.subtotal * i.gst_percent / 100, 2) or i.total <> i.subtotal + i.gst_amount)),
  0::bigint,
  'every seeded total is the subtotal plus GST'
);
```
Replace with:
```sql
select is(
  (select count(*) from public.invoices i where i.id::text like 'f1000000-%'
     and (i.gst_amount <> round(i.subtotal * i.gst_percent / 100, 2) or i.total <> i.subtotal + i.gst_amount + i.tip)),
  0::bigint,
  'every seeded total is the subtotal plus GST plus tip'
);

select is(
  (select count(*) from public.invoices i where i.id::text like 'f1000000-%'
     and i.total_hours <> (select coalesce(sum(l.quantity), 0) from public.invoice_lines l where l.invoice_id = i.id)),
  0::bigint,
  'every seeded total_hours is the sum of its line quantities'
);

select is(
  (select t.company_billed_to_id::text
     from public.invoices i
     join public.invoice_templates t on t.id = i.invoice_template_id
    where i.id = 'f1000000-0000-0000-0000-000000000002'),
  'b0000000-0000-0000-0000-000000000003',
  'the invoice billed to Maids in Pink uses the Maids in Pink billed-to template'
);
```

#### Step 4b. Update `company_billing_details`, `company_billing_details_seed`, and `save_company` pgTAP tests

1. Edit `supabase/tests/database/company_billing_details.test.sql`:
- Find (line 5):
```sql
select plan(23);
```
- Replace with:
```sql
select plan(25);
```
- Find (lines 124–129):
```sql
select throws_ok(
  $$update public.company_billing_details set invoice_email = '   ' where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'invoice_email cannot be blank'
);
```
- Replace with:
```sql
select throws_ok(
  $$update public.company_billing_details set name = '   ' where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'billing name cannot be blank'
);
select lives_ok(
  $$update public.company_billing_details set name = 'BD Co Inc.' where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  'billing name can be set'
);
select throws_ok(
  $$update public.company_billing_details set invoice_email = '   ' where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'invoice_email cannot be blank'
);
```

2. Edit `supabase/tests/database/company_billing_details_seed.test.sql`:
- Find (line 5):
```sql
select plan(8);
```
- Replace with:
```sql
select plan(9);
```
- Find (lines 65–69):
```sql
select * from finish();
rollback;
```
- Replace with:
```sql
select is(
  (select b.name from public.company_billing_details b join public.companies c on c.id = b.company_id where c.name = 'The Tidy Team'),
  'Dally Summers',
  'The Tidy Team has its billing name seeded'
);

select * from finish();
rollback;
```

3. Edit `supabase/tests/database/save_company.test.sql`:
- Find (line 7):
```sql
select plan(23);
```
- Replace with:
```sql
select plan(25);
```
- Find (lines 38–47):
```sql
select lives_ok(
  $$select public.save_company(
      p_name => 'Save Co', p_color_motif => 'red',
      p_email => 'hello@save.test.local', p_contact_no => '+1 780 555 0101',
      p_invoice_email => 'accounts@save.test.local', p_gst_percent => 10,
      p_address_line_1 => '1 Main Street', p_address_line_2 => 'Suite 1',
      p_city => 'Edmonton', p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
  'an Admin can create a company with its contact and billing details'
);
```
- Replace with:
```sql
select lives_ok(
  $$select public.save_company(
      p_name => 'Save Co', p_color_motif => 'red',
      p_email => 'hello@save.test.local', p_contact_no => '+1 780 555 0101',
      p_invoice_email => 'accounts@save.test.local', p_gst_percent => 10,
      p_address_line_1 => '1 Main Street', p_address_line_2 => 'Suite 1',
      p_city => 'Edmonton', p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA',
      p_billing_name => '  Save Co Inc.  ')$$,
  'an Admin can create a company with its contact and billing details'
);
select is(
  (select b.name from public.company_billing_details b
     join public.companies c on c.id = b.company_id where c.name = 'Save Co'),
  'Save Co Inc.',
  'the billing name is saved trimmed'
);
```
- Find (lines 76–82):
```sql
select is(
  (select b.address_line_2 from public.company_billing_details b
     join public.companies c on c.id = b.company_id where c.name = 'Save Co Renamed'),
  null::text,
  'an address line left out is cleared'
);
```
- Replace with:
```sql
select is(
  (select b.address_line_2 from public.company_billing_details b
     join public.companies c on c.id = b.company_id where c.name = 'Save Co Renamed'),
  null::text,
  'an address line left out is cleared'
);
select is(
  (select b.name from public.company_billing_details b
     join public.companies c on c.id = b.company_id where c.name = 'Save Co Renamed'),
  null::text,
  'a billing name left out is cleared'
);
```

#### Step 5. Phase 1 Gate

```bash
pnpm test:db
```

**Expect:** All pgTAP tests pass with 0 failures.

---

### Phase 2: `render-invoice` edge function, invoice templates, and Deno tests

#### Step 6. Replace `supabase/functions/render-invoice/view.ts`

Write `supabase/functions/render-invoice/view.ts` with exact content:

```ts
// Pure helpers for the render-invoice edge function: turn an invoice into the values the template
// placeholders need (docs/architecture/0018-Invoice-Templates.md). No imports, so it runs anywhere.

export interface Address {
  address_line_1: string | null
  address_line_2: string | null
  city: string | null
  province_state: string | null
  postal_code: string | null
  country_code: string | null
}

export interface RenderLine {
  description: string | null
  service_date?: string | null
  customer_name?: string | null
  service_address?: string | null
  quantity: number
  unit_price: number
  amount: number
}

export interface RenderInput {
  // null for a draft that has no number yet.
  invoiceNumber: string | null
  // 'YYYY-MM-DD'
  invoiceDate: string
  dueDate: string | null
  notes: string | null
  termsAndConditions: string | null
  voided: boolean
  issuer: {
    name: string
    billingName?: string | null
    invoiceEmail: string | null
    contactNo: string | null
    address: Address | null
  }
  // A company: its billing address, invoice email and contact number. A client: the address of the property
  // and the contact number of the contact on the client's cleaning job (null when it has none); no email.
  billTo: {
    name: string
    address: Address | null
    email: string | null
    contactNo: string | null
  }
  gstPercent: number
  subtotal: number
  gstAmount: number
  tip?: number
  total: number
  totalHours?: number
  lines: RenderLine[]
  // Where the company's asset folder is served from, without a trailing slash.
  assetsUrl: string
  // True when invoice-assets/<company id>/logo.png exists in Storage.
  hasLogo: boolean
}

const LOCALE = 'en-CA'
const CURRENCY = 'CAD'

export const NUMBER_PLACEHOLDER = 'Invoice #'

export function formatMoney(value: number): string {
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY }).format(value)
}

// '2026-12-01' becomes 'December 1, 2026'. The date has no time zone, so it is read as UTC and printed as UTC.
export function formatDate(value: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))
}

// '2' stays '2' and '1.50' becomes '1.5'.
export function formatQuantity(value: number): string {
  return String(Number(value))
}

export function formatAddress(address: Address | null): string {
  if (!address) return ''
  return [
    address.address_line_1,
    address.address_line_2,
    address.city,
    address.province_state,
    address.postal_code,
    address.country_code,
  ]
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0)
    .join(', ')
}

// The placeholders 0018 lists, plus the three older ones (line_items, property_address, service_date) that
// the templates of the other companies still use. Money and dates are already formatted. A section
// ({{#notes}}, {{#tip}}) is false when there is nothing to show.
export function buildView(input: RenderInput): Record<string, unknown> {
  const lines = input.lines.map((line, index) => {
    const qty = formatQuantity(line.quantity)
    return {
      position: String(index + 1),
      description: line.description ?? '',
      service_date: line.service_date ? formatDate(line.service_date) : '',
      customer_name: line.customer_name ?? '',
      service_address: line.service_address ?? '',
      quantity: qty,
      hours: qty,
      unit_price: formatMoney(line.unit_price),
      amount: formatMoney(line.amount),
    }
  })

  const tipValue = Number(input.tip ?? 0)
  const totalHoursValue =
    input.totalHours ?? input.lines.reduce((sum, line) => sum + Number(line.quantity), 0)

  return {
    company_name: input.issuer.name,
    company_billing_name: input.issuer.billingName?.trim() || '',
    company_address: formatAddress(input.issuer.address),
    invoice_number: input.invoiceNumber ?? '',
    // For <title>: a draft with no number names its PDF "Invoice #" (no "Assigned on save").
    invoice_title: input.invoiceNumber ?? NUMBER_PLACEHOLDER,
    date_today: formatDate(input.invoiceDate),
    due_date: input.dueDate ? formatDate(input.dueDate) : '',
    client_full_name: input.billTo.name,
    bill_to_address: formatAddress(input.billTo.address),
    invoice_email: input.issuer.invoiceEmail ?? '',
    company_contact_no: input.issuer.contactNo ?? '',
    billing_name: input.billTo.name,
    billing_address: formatAddress(input.billTo.address),
    billing_email: input.billTo.email ?? '',
    billing_contact_no: input.billTo.contactNo ?? '',
    gst_percent: String(Number(input.gstPercent)),
    subtotal: formatMoney(input.subtotal),
    gst_amount: formatMoney(input.gstAmount),
    tip: tipValue > 0 ? formatMoney(tipValue) : false,
    total_due: formatMoney(input.total),
    total_hours: formatQuantity(totalHoursValue),
    lines,
    line_items: lines
      .map((line) => `${line.description || line.customer_name}: ${line.amount}`)
      .join('\n'),
    notes: input.notes && input.notes.trim().length > 0 ? input.notes : false,
    // The Tidy Team pages print a default sentence when the invoice has no terms and conditions.
    terms_and_conditions:
      input.termsAndConditions && input.termsAndConditions.trim().length > 0
        ? input.termsAndConditions
        : false,
    voided: input.voided,
    assets_url: input.assetsUrl,
    has_logo: input.hasLogo,
    property_address: '',
    service_date: '',
  }
}

// A template may not use {{{name}}} or {{&name}}: those print a value without escaping it.
const UNESCAPED = /\{\{\{|\{\{&/

export function hasUnescapedPlaceholder(template: string): boolean {
  return UNESCAPED.test(template)
}
```

#### Step 7. Update `supabase/functions/render-invoice/index.ts`

Edit `supabase/functions/render-invoice/index.ts`:

1. Find (lines 7–9):
```ts
//   { issued_by_company_id, client_id | null, bill_to_company_id | null, variant, invoice_date, due_date,
//     notes, terms_and_conditions, lines: [{ description, quantity, unit_price }] }. Totals come from the
//   database function price_invoice_lines, the same one a save uses.
```
Replace with:
```ts
//   { issued_by_company_id, client_id | null, bill_to_company_id | null, variant, invoice_date, due_date,
//     notes, terms_and_conditions, tip?, lines: [{ description?, service_date?, customer_name?, service_address?, quantity, unit_price }] }.
//   Totals come from the database function price_invoice_lines, the same one a save uses.
```

2. Find (lines 65–85):
```ts
async function billingDetails(db: Db, companyId: string) {
  const { data, error } = await db
    .from('company_billing_details')
    .select(
      'invoice_email, address_line_1, address_line_2, city, province_state, postal_code, country_code',
    )
    .eq('company_id', companyId)
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  const address: Address | null = data
    ? {
        address_line_1: data.address_line_1,
        address_line_2: data.address_line_2,
        city: data.city,
        province_state: data.province_state,
        postal_code: data.postal_code,
        country_code: data.country_code,
      }
    : null
  return { invoiceEmail: (data?.invoice_email as string | null) ?? null, address }
}
```
Replace with:
```ts
async function billingDetails(db: Db, companyId: string) {
  const { data, error } = await db
    .from('company_billing_details')
    .select(
      'name, invoice_email, address_line_1, address_line_2, city, province_state, postal_code, country_code',
    )
    .eq('company_id', companyId)
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  const address: Address | null = data
    ? {
        address_line_1: data.address_line_1,
        address_line_2: data.address_line_2,
        city: data.city,
        province_state: data.province_state,
        postal_code: data.postal_code,
        country_code: data.country_code,
      }
    : null
  return {
    billingName: (data?.name as string | null) ?? null,
    invoiceEmail: (data?.invoice_email as string | null) ?? null,
    address,
  }
}
```

3. Find (lines 181–215):
```ts
  const lines = [...(inv.invoice_lines as Array<Record<string, number | string>>)]
    .sort((a, b) => Number(a.position) - Number(b.position))
    .map((l): RenderLine => ({
      description: String(l.description),
      quantity: Number(l.quantity),
      unit_price: Number(l.unit_price),
      amount: Math.round(Number(l.quantity) * Number(l.unit_price) * 100) / 100,
    }))

  return {
    template: (inv.invoice_templates as { template: string }).template,
    input: {
      invoiceNumber: inv.invoice_number,
      invoiceDate: inv.invoice_date,
      dueDate: inv.due_date,
      notes: inv.notes,
      termsAndConditions: inv.terms_and_conditions,
      voided: inv.invoice_status_id === VOID_STATUS_ID,
      issuer: {
        name: issuer.name,
        invoiceEmail: issuerBilling.invoiceEmail,
        contactNo: issuer.contactNo,
        address: issuerBilling.address,
      },
      billTo,
      gstPercent: Number(inv.gst_percent),
      subtotal: Number(inv.subtotal),
      gstAmount: Number(inv.gst_amount),
      total: Number(inv.total),
      lines,
      assetsUrl: assetsBaseUrl(issuerId),
      hasLogo,
    },
  }
```
Replace with:
```ts
  const lines = [...(inv.invoice_lines as Array<Record<string, unknown>>)]
    .sort((a, b) => Number(a.position) - Number(b.position))
    .map((l): RenderLine => ({
      description: l.description == null ? null : String(l.description),
      service_date: l.service_date == null ? null : String(l.service_date),
      customer_name: l.customer_name == null ? null : String(l.customer_name),
      service_address: l.service_address == null ? null : String(l.service_address),
      quantity: Number(l.quantity),
      unit_price: Number(l.unit_price),
      amount: Math.round(Number(l.quantity) * Number(l.unit_price) * 100) / 100,
    }))

  return {
    template: (inv.invoice_templates as { template: string }).template,
    input: {
      invoiceNumber: inv.invoice_number,
      invoiceDate: inv.invoice_date,
      dueDate: inv.due_date,
      notes: inv.notes,
      termsAndConditions: inv.terms_and_conditions,
      voided: inv.invoice_status_id === VOID_STATUS_ID,
      issuer: {
        name: issuer.name,
        billingName: issuerBilling.billingName,
        invoiceEmail: issuerBilling.invoiceEmail,
        contactNo: issuer.contactNo,
        address: issuerBilling.address,
      },
      billTo,
      gstPercent: Number(inv.gst_percent),
      subtotal: Number(inv.subtotal),
      gstAmount: Number(inv.gst_amount),
      tip: Number(inv.tip ?? 0),
      total: Number(inv.total),
      totalHours: Number(
        inv.total_hours ?? lines.reduce((sum, line) => sum + line.quantity, 0),
      ),
      lines,
      assetsUrl: assetsBaseUrl(issuerId),
      hasLogo,
    },
  }
```

4. Find (lines 280–329):
```ts
  const { data: priced, error: priceError } = await db.rpc('price_invoice_lines', {
    p_lines: draft.lines,
    p_company_id: issuerId,
  })
  if (priceError) throw new HttpError(priceError.code === '22023' ? 422 : 500, priceError.message)

  const template = await findDraftTemplate(db, issuerId, draft.variant, billToCompanyId)

  const issuerBilling = await billingDetails(db, issuerId)
  const billTo = await loadBillTo(db, clientId, billToCompanyId)
  const issuer = await companyContact(db, issuerId)
  const hasLogo = await hasCompanyLogo(db, issuerId)

  return {
    template,
    input: {
      // An edited draft already has its number (display only); a new one gets it on save.
      invoiceNumber:
        typeof draft.invoice_number === 'string' && draft.invoice_number.trim() !== ''
          ? draft.invoice_number
          : null,
      invoiceDate: draft.invoice_date,
      dueDate: (draft.due_date as string | null | undefined) ?? null,
      notes: typeof draft.notes === 'string' ? draft.notes : null,
      termsAndConditions:
        typeof draft.terms_and_conditions === 'string' ? draft.terms_and_conditions : null,
      voided: false,
      issuer: {
        name: issuer.name,
        invoiceEmail: issuerBilling.invoiceEmail,
        contactNo: issuer.contactNo,
        address: issuerBilling.address,
      },
      billTo,
      gstPercent: Number(priced.gst_percent),
      subtotal: Number(priced.subtotal),
      gstAmount: Number(priced.gst_amount),
      total: Number(priced.total),
      lines: (priced.lines as RenderLine[]).map((l) => ({
        description: l.description,
        quantity: Number(l.quantity),
        unit_price: Number(l.unit_price),
        amount: Number(l.amount),
      })),
      assetsUrl: assetsBaseUrl(issuerId),
      hasLogo,
    },
  }
```
Replace with:
```ts
  const rawTip = draft.tip ?? 0
  if (typeof rawTip !== 'number' || !Number.isFinite(rawTip) || rawTip < 0) {
    throw new HttpError(400, 'tip must be 0 or more')
  }

  const { data: priced, error: priceError } = await db.rpc('price_invoice_lines', {
    p_lines: draft.lines,
    p_company_id: issuerId,
    p_tip: rawTip,
  })
  if (priceError) throw new HttpError(priceError.code === '22023' ? 422 : 500, priceError.message)

  const template = await findDraftTemplate(db, issuerId, draft.variant, billToCompanyId)

  const issuerBilling = await billingDetails(db, issuerId)
  const billTo = await loadBillTo(db, clientId, billToCompanyId)
  const issuer = await companyContact(db, issuerId)
  const hasLogo = await hasCompanyLogo(db, issuerId)

  const pricedLines = (priced.lines as RenderLine[]).map((l) => ({
    description: l.description ?? null,
    service_date: l.service_date ?? null,
    customer_name: l.customer_name ?? null,
    service_address: l.service_address ?? null,
    quantity: Number(l.quantity),
    unit_price: Number(l.unit_price),
    amount: Number(l.amount),
  }))

  return {
    template,
    input: {
      // An edited draft already has its number (display only); a new one gets it on save.
      invoiceNumber:
        typeof draft.invoice_number === 'string' && draft.invoice_number.trim() !== ''
          ? draft.invoice_number
          : null,
      invoiceDate: draft.invoice_date,
      dueDate: (draft.due_date as string | null | undefined) ?? null,
      notes: typeof draft.notes === 'string' ? draft.notes : null,
      termsAndConditions:
        typeof draft.terms_and_conditions === 'string' ? draft.terms_and_conditions : null,
      voided: false,
      issuer: {
        name: issuer.name,
        billingName: issuerBilling.billingName,
        invoiceEmail: issuerBilling.invoiceEmail,
        contactNo: issuer.contactNo,
        address: issuerBilling.address,
      },
      billTo,
      gstPercent: Number(priced.gst_percent),
      subtotal: Number(priced.subtotal),
      gstAmount: Number(priced.gst_amount),
      tip: Number(priced.tip ?? 0),
      total: Number(priced.total),
      totalHours: Number(
        priced.total_hours ?? pricedLines.reduce((sum, line) => sum + line.quantity, 0),
      ),
      lines: pricedLines,
      assetsUrl: assetsBaseUrl(issuerId),
      hasLogo,
    },
  }
```

#### Step 8. Update the Tidy Team invoice templates

1. Replace `supabase/seeds/invoice_templates/tidy-team-to-maids-in-pink.html` with exact content:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_title}}</title>
    <style>
      /* The Tidy Team -> Maids in Pink invoice template (T3C-S86 / T3C-S106). Matches the MIP partner
         invoice layout: coral-pink wordmark and tagline top-left, bold INVOICE top-right, two-column
         Billed To and From blocks, pink-header black-bordered line table (Date / Customer, Service
         Address, Hours, Rate, Amount), Total Manpower Hours + optional Tip + pink TOTAL DUE bar,
         PAYMENT TERMS with invoice reference, and partner-rate notes. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --pink: #ed4b73;
        --ink: #222222;
        --border: #111111;
        --muted: #4a4a4a;
        --ground: #f7f7f7;
        --void: #b3260b;
        --pad: 16mm;
        --gap: 7mm;
        --font: Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        background: var(--ground);
        color: var(--ink);
        font-family: var(--font);
        font-size: 10pt;
        line-height: 1.45;
      }

      p,
      h1,
      h2 {
        margin: 0;
      }

      .sheet {
        position: relative;
        width: 210mm;
        max-width: 100%;
        min-height: 297mm;
        margin: 24px auto;
        padding: var(--pad);
        background: #fff;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.14);
      }

      .head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--gap);
      }

      .brand-name {
        color: var(--pink);
        font-size: 14.5pt;
        font-weight: 700;
        letter-spacing: 0.02em;
        line-height: 1.25;
        text-transform: uppercase;
      }

      .tagline {
        margin-top: 1mm;
        color: var(--muted);
        font-size: 9pt;
      }

      .title {
        text-align: right;
      }

      .doc-title {
        color: #2b2b2b;
        font-size: 34pt;
        font-weight: 800;
        letter-spacing: 0.02em;
        line-height: 1;
        text-transform: uppercase;
      }

      .inv-number {
        margin-top: 1.5mm;
        font-size: 10pt;
        font-variant-numeric: tabular-nums;
      }

      .parties {
        display: flex;
        justify-content: space-between;
        gap: 10mm;
        margin-top: var(--gap);
      }

      .party {
        flex: 1 1 0;
        min-width: 0;
      }

      .pink-label {
        color: var(--pink);
        font-size: 10pt;
        font-weight: 500;
      }

      .bill-name {
        margin-top: 1.5mm;
        font-size: 16pt;
        font-weight: 700;
      }

      .from-name {
        margin-top: 1.5mm;
        font-size: 11pt;
        font-weight: 700;
      }

      .party p:not(.pink-label):not(.bill-name):not(.from-name) {
        color: var(--muted);
        font-size: 9.5pt;
        overflow-wrap: anywhere;
      }

      .meta {
        margin-top: 2mm;
      }

      .meta p {
        color: var(--muted);
        font-size: 9.5pt;
        font-variant-numeric: tabular-nums;
      }

      .lines {
        width: 100%;
        margin-top: 6mm;
        border-collapse: collapse;
        table-layout: fixed;
      }

      .lines thead {
        display: table-header-group;
      }

      .lines tr {
        break-inside: avoid;
      }

      .lines th {
        padding: 2.5mm 3mm;
        border: 1px solid var(--border);
        background: var(--pink);
        color: var(--border);
        font-size: 9.5pt;
        font-weight: 700;
        text-align: center;
      }

      .lines td {
        padding: 2.5mm 3mm;
        border: 1px solid var(--border);
        vertical-align: middle;
      }

      .lines .date-customer {
        width: 24%;
        text-align: left;
        overflow-wrap: anywhere;
      }

      .lines .line-date {
        color: var(--muted);
        font-size: 9pt;
        font-variant-numeric: tabular-nums;
      }

      .lines .line-customer {
        font-weight: 600;
      }

      .lines .address {
        width: 36%;
        text-align: left;
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 14.5%;
        text-align: center;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.hours,
      .lines td.hours {
        width: 11%;
      }

      .summary {
        display: flex;
        justify-content: flex-end;
        margin-top: 6mm;
        break-inside: avoid;
      }

      .summary > div {
        width: 48%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1.5mm 3mm;
        font-weight: 400;
      }

      .totals th {
        color: var(--ink);
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding: 2mm 3mm;
        background: var(--pink);
        color: #fff;
        font-size: 11.5pt;
        font-weight: 700;
      }

      .extras {
        margin-top: 9mm;
      }

      .extras > div + div {
        margin-top: 6mm;
      }

      .extras > div {
        break-inside: avoid;
      }

      .terms-heading {
        color: var(--pink);
        font-size: 10pt;
        font-weight: 700;
        text-transform: uppercase;
      }

      .thanks-heading {
        color: var(--pink);
        font-size: 13pt;
        font-weight: 700;
      }

      .extras .text {
        margin-top: 1.5mm;
        font-size: 10pt;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }

      .notes-body {
        font-weight: 700;
      }

      .void {
        position: fixed;
        top: 45%;
        left: 50%;
        z-index: 1;
        padding: 2mm 10mm;
        border: 2mm solid var(--void);
        border-radius: 4mm;
        color: var(--void);
        font-size: 72pt;
        font-weight: 800;
        letter-spacing: 0.15em;
        opacity: 0.25;
        pointer-events: none;
        text-transform: uppercase;
        transform: translate(-50%, -50%) rotate(-24deg);
      }

      @page {
        size: A4;
        margin: 14mm 0;
      }

      @page :first {
        margin-top: 0;
      }

      @media print {
        body {
          background: #fff;
        }

        .sheet {
          width: auto;
          max-width: none;
          min-height: 0;
          margin: 0;
          padding: var(--pad) var(--pad) 0;
          box-shadow: none;
        }
      }

      @media (max-width: 600px) {
        :root {
          --pad: 6mm;
          --gap: 6mm;
        }

        .sheet {
          min-height: 0;
          margin: 0;
        }

        .head,
        .parties {
          flex-direction: column;
        }

        .summary > div {
          width: 100%;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <header class="head">
        <div>
          <p class="brand-name">{{company_name}}</p>
          <p class="tagline">Professional &bull; Reliable &bull; Insured</p>
        </div>
        <div class="title">
          <h1 class="doc-title">Invoice</h1>
          <p class="inv-number"><strong>Invoice #:</strong> {{#invoice_number}}{{invoice_number}}{{/invoice_number}}{{^invoice_number}}Assigned on save{{/invoice_number}}</p>
        </div>
      </header>

      <section class="parties">
        <div class="party">
          <p class="pink-label">Billed To :</p>
          <p class="bill-name">{{billing_name}}</p>
          {{#billing_address}}
          <p>{{billing_address}}</p>
          {{/billing_address}} {{#billing_email}}
          <p>{{billing_email}}</p>
          {{/billing_email}} {{#billing_contact_no}}
          <p>{{billing_contact_no}}</p>
          {{/billing_contact_no}}
          <div class="meta">
            <p><span>Invoice date:</span> <span>{{date_today}}</span></p>
            {{#due_date}}
            <p><span>Due date:</span> <span>{{due_date}}</span></p>
            {{/due_date}}
          </div>
        </div>
        <div class="party">
          <p class="pink-label">From :</p>
          <p class="from-name">{{company_name}}</p>
          {{#company_address}}
          <p>{{company_address}}</p>
          {{/company_address}} {{#company_contact_no}}
          <p>{{company_contact_no}}</p>
          {{/company_contact_no}} {{#invoice_email}}
          <p>{{invoice_email}}</p>
          {{/invoice_email}}
        </div>
      </section>

      <table class="lines">
        <thead>
          <tr>
            <th class="date-customer" scope="col">Date / Customer</th>
            <th class="address" scope="col">Service Address</th>
            <th class="num hours" scope="col">Hours</th>
            <th class="num" scope="col">Rate</th>
            <th class="num" scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#lines}}
          <tr>
            <td class="date-customer">
              {{#service_date}}<div class="line-date">{{service_date}}</div>{{/service_date}}{{#customer_name}}<div class="line-customer">{{customer_name}}</div>{{/customer_name}}{{^service_date}}{{^customer_name}}{{description}}{{/customer_name}}{{/service_date}}
            </td>
            <td class="address">{{service_address}}</td>
            <td class="num hours">{{hours}}</td>
            <td class="num">{{unit_price}}</td>
            <td class="num">{{amount}}</td>
          </tr>
          {{/lines}}
        </tbody>
      </table>

      <section class="summary">
        <div>
          <table class="totals">
            <tbody>
              <tr>
                <th scope="row">Total Manpower Hours</th>
                <td>{{total_hours}}</td>
              </tr>
              <tr>
                <th scope="row">Subtotal</th>
                <td>{{subtotal}}</td>
              </tr>
              <tr>
                <th scope="row">GST {{gst_percent}}%</th>
                <td>{{gst_amount}}</td>
              </tr>
              {{#tip}}
              <tr>
                <th scope="row">Tip</th>
                <td>{{tip}}</td>
              </tr>
              {{/tip}}
              <tr class="grand">
                <th scope="row">TOTAL DUE</th>
                <td>{{total_due}}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="extras">
        {{^voided}}
        <div class="terms_and_conditions">
          <p class="terms-heading">Payment Terms</p>
          {{#terms_and_conditions}}
          <p class="text">{{terms_and_conditions}}</p>
          {{/terms_and_conditions}} {{^terms_and_conditions}}
          <p class="text">
            Payment is due upon receipt. Please reference invoice
            <strong>{{#invoice_number}}{{invoice_number}}{{/invoice_number}}{{^invoice_number}}Assigned on save{{/invoice_number}}</strong>
            with payment.
          </p>
          {{/terms_and_conditions}}
        </div>
        {{/voided}}
        <div>
          <p class="thanks-heading">Thank you for your business!</p>
          {{#notes}}
          <p class="text notes-body">{{notes}}</p>
          {{/notes}} {{^notes}}
          <p class="text notes-body">
            This invoice reflects the regular-cleaning partner rate of $30.00 and move-in / move-out
            cleaning partner rate of $32.00 per manpower hour. GST has been added.
          </p>
          {{/notes}}
        </div>
      </section>

      {{#voided}}
      <p class="void">Void</p>
      {{/voided}}
    </main>
  </body>
</html>
```

2. Edit `supabase/seeds/invoice_templates/tidy-team-classic.html`:
- Find (lines 379–382):
```html
          {{/has_logo}}
          <p class="sender">{{company_name}}</p>
          {{#company_address}}
```
- Replace with:
```html
          {{/has_logo}}
          <p class="sender">{{company_name}}</p>
          {{#company_billing_name}}
          <p>{{company_billing_name}}</p>
          {{/company_billing_name}}
          {{#company_address}}
```
- Find (lines 447–453):
```html
              <tr>
                <th scope="row">GST ({{gst_percent}}%)</th>
                <td>{{gst_amount}}</td>
              </tr>
              <tr class="grand">
                <th scope="row">TOTAL</th>
```
- Replace with:
```html
              <tr>
                <th scope="row">GST ({{gst_percent}}%)</th>
                <td>{{gst_amount}}</td>
              </tr>
              {{#tip}}
              <tr>
                <th scope="row">Tip</th>
                <td>{{tip}}</td>
              </tr>
              {{/tip}}
              <tr class="grand">
                <th scope="row">TOTAL</th>
```

3. Edit `supabase/seeds/invoice_templates/tidy-team-modern.html`:
- Find (lines 395–408):
```html
            {{/has_logo}}
            <p class="sender">{{company_name}}</p>
          </div>
          <h1>Invoice</h1>
        </div>
        <div class="bar"></div>
      </header>

      <section class="parties">
        <div class="party">
          <p class="label">From</p>
          <p class="name">{{company_name}}</p>
          {{#company_address}}
```
- Replace with:
```html
            {{/has_logo}}
            <p class="sender">{{company_name}}</p>
          </div>
          <h1>Invoice</h1>
        </div>
        <div class="bar"></div>
      </header>

      <section class="parties">
        <div class="party">
          <p class="label">From</p>
          <p class="name">{{company_name}}</p>
          {{#company_billing_name}}
          <p>{{company_billing_name}}</p>
          {{/company_billing_name}}
          {{#company_address}}
```
- Find (lines 465–471):
```html
              <tr>
                <th scope="row">GST ({{gst_percent}}%)</th>
                <td>{{gst_amount}}</td>
              </tr>
              <tr class="grand">
                <th scope="row">Total (CAD)</th>
```
- Replace with:
```html
              <tr>
                <th scope="row">GST ({{gst_percent}}%)</th>
                <td>{{gst_amount}}</td>
              </tr>
              {{#tip}}
              <tr>
                <th scope="row">Tip</th>
                <td>{{tip}}</td>
              </tr>
              {{/tip}}
              <tr class="grand">
                <th scope="row">Total (CAD)</th>
```

4. Edit `supabase/seeds/invoice_templates/tidy-team-two-tone.html`:
- Find (lines 388–391):
```html
          {{/has_logo}}
          <p class="sender">{{company_name}}</p>
          {{#company_address}}
```
- Replace with:
```html
          {{/has_logo}}
          <p class="sender">{{company_name}}</p>
          {{#company_billing_name}}
          <p>{{company_billing_name}}</p>
          {{/company_billing_name}}
          {{#company_address}}
```
- Find (lines 454–460):
```html
                <tr>
                  <th scope="row">GST ({{gst_percent}}%)</th>
                  <td>{{gst_amount}}</td>
                </tr>
                <tr class="grand">
                  <th scope="row">Total (CAD)</th>
```
- Replace with:
```html
                <tr>
                  <th scope="row">GST ({{gst_percent}}%)</th>
                  <td>{{gst_amount}}</td>
                </tr>
                {{#tip}}
                <tr>
                  <th scope="row">Tip</th>
                  <td>{{tip}}</td>
                </tr>
                {{/tip}}
                <tr class="grand">
                  <th scope="row">Total (CAD)</th>
```

5. Edit `supabase/seeds/invoice_templates/tidy-team-bold-header.html`:
- Find (lines 425–428):
```html
          {{/has_logo}}
          <p class="sender">{{company_name}}</p>
          {{#company_contact_no}}
```
- Replace with:
```html
          {{/has_logo}}
          <p class="sender">{{company_name}}</p>
          {{#company_billing_name}}
          <p>{{company_billing_name}}</p>
          {{/company_billing_name}}
          {{#company_contact_no}}
```
- Find (lines 487–493):
```html
                <tr>
                  <th scope="row">GST ({{gst_percent}}%)</th>
                  <td>{{gst_amount}}</td>
                </tr>
                <tr class="grand">
                  <th scope="row">Total (CAD)</th>
```
- Replace with:
```html
                <tr>
                  <th scope="row">GST ({{gst_percent}}%)</th>
                  <td>{{gst_amount}}</td>
                </tr>
                {{#tip}}
                <tr>
                  <th scope="row">Tip</th>
                  <td>{{tip}}</td>
                </tr>
                {{/tip}}
                <tr class="grand">
                  <th scope="row">Total (CAD)</th>
```

#### Step 9. Regenerate `supabase/seeds/24_invoice_template_styles.sql` and update `supabase/tests/database/invoice_templates_seed.test.sql`

Run Python to rebuild `supabase/seeds/24_invoice_template_styles.sql` verbatim from the 5 HTML files:

```bash
python3 - <<'PY'
from pathlib import Path

root = Path('supabase/seeds')
entries = [
    ('21000000-0000-0000-0000-000000000001', 'classic', 'null::uuid', 'tidy-team-classic.html'),
    ('21000000-0000-0000-0000-000000000002', 'modern', 'null::uuid', 'tidy-team-modern.html'),
    ('21000000-0000-0000-0000-000000000003', 'two-tone', 'null::uuid', 'tidy-team-two-tone.html'),
    ('21000000-0000-0000-0000-000000000004', 'bold-header', 'null::uuid', 'tidy-team-bold-header.html'),
    ('21000000-0000-0000-0000-000000000005', 'classic', "'b0000000-0000-0000-0000-000000000003'::uuid", 'tidy-team-to-maids-in-pink.html'),
]

header = """-- Local development seed: invoice template styles. NEVER run against a hosted project.

-- The Tidy Team's four general invoice styles (classic, modern, two-tone, bold-header) plus its
-- Maids in Pink billed-to template (company_billed_to_id = b0000000-0000-0000-0000-000000000003),
-- each version 1, approved (draft = false) and not locked. Each page is a verbatim copy of
-- supabase/seeds/invoice_templates/*.html, which is the file to edit; the Deno test
-- supabase/functions/render-invoice/templates.test.ts fails when a copy here differs from its file.
-- Runs after 21_invoice_templates.sql and before 23_invoices.sql, so the seeded invoice billed to
-- Maids in Pink can use its billed-to template. A locked row is left as it is.
-- Fixed ids keep open browser tabs and seeded invoices valid across `supabase db reset`.
-- Safe to run more than once.
insert into public.invoice_templates as t (id, company_id, company_billed_to_id, variant, version, draft, template)
select v.id::uuid, 'b0000000-0000-0000-0000-000000000001', v.company_billed_to_id, v.variant, 1, false, v.template
from (values
"""

rows = []
for tid, variant, billed_to, fname in entries:
    html = (root / 'invoice_templates' / fname).read_text(encoding='utf-8')
    assert '$html$' not in html, f'$html$ found in {fname}'
    rows.append(f"  ('{tid}', '{variant}', {billed_to}, $html${html}$html$)")

footer = """
) as v (id, variant, company_billed_to_id, template)
on conflict (company_id, company_billed_to_id, variant, version) do update
  set template = excluded.template
  where not t.locked and t.template is distinct from excluded.template;
"""

(root / '24_invoice_template_styles.sql').write_text(header + ',\n'.join(rows) + footer, encoding='utf-8')
PY
```

Edit `supabase/tests/database/invoice_templates_seed.test.sql`:

- Find (lines 78–84):
```sql
select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template like '%<title>{{invoice_title}}</title>%'
     and template like '%{{#lines}}%{{description}}%{{quantity}}%{{unit_price}}%{{amount}}%{{/lines}}%'),
  5::bigint,
  'every Tidy Team template is titled by the invoice number (or "Invoice #") and has a table of its lines'
);
```
- Replace with:
```sql
select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and company_billed_to_id is null
     and template like '%<title>{{invoice_title}}</title>%'
     and template like '%{{company_name}}%'
     and template like '%{{company_billing_name}}%'
     and template like '%{{#lines}}%{{description}}%{{quantity}}%{{unit_price}}%{{amount}}%{{/lines}}%'),
  4::bigint,
  'every general Tidy Team template is titled by the invoice number (or "Invoice #"), uses {{company_name}} and {{company_billing_name}}, and has a table of its lines'
);
```

- Find (lines 106–116):
```sql
select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and company_billed_to_id = 'b0000000-0000-0000-0000-000000000003'
     and variant = 'classic' and not draft
     and template like '%{{#notes}}%' and template like '%{{#voided}}%' and template not ilike '%paid%'
     and template like '%{{#terms_and_conditions}}%'
     and template like '%class="terms_and_conditions"%'
     and template like '%Payment Terms%'),
  1::bigint,
  'The Tidy Team has an approved classic template for billing Maids in Pink'
);
```
- Replace with:
```sql
select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and company_billed_to_id = 'b0000000-0000-0000-0000-000000000003'
     and variant = 'classic' and not draft
     and template like '%<title>{{invoice_title}}</title>%'
     and template like '%{{company_name}}%'
     and template not like '%{{company_billing_name}}%'
     and template like '%{{#lines}}%{{service_date}}%{{customer_name}}%{{service_address}}%{{hours}}%{{unit_price}}%{{amount}}%{{/lines}}%'
     and template not like '%{{quantity}}%'
     and template like '%{{total_hours}}%'
     and template like '%{{#tip}}%{{tip}}%{{/tip}}%'
     and template like '%{{#notes}}%' and template like '%{{#voided}}%' and template not ilike '%paid%'
     and template like '%{{#terms_and_conditions}}%'
     and template like '%class="terms_and_conditions"%'
     and template like '%Payment Terms%'),
  1::bigint,
  'The Tidy Team has an approved classic template for billing Maids in Pink with MIP columns, tip and total hours'
);
```

#### Step 10. Update Deno tests (`view.test.ts`, `index.test.ts`, `templates.test.ts`)

1. Edit `supabase/functions/render-invoice/view.test.ts`:
- Find (lines 68–80):
```ts
Deno.test('buildView formats the values and shows sections only when set', () => {
  const view = buildView(input())
  assertEquals(view.invoice_number, 'TT-20261201-01')
  assertEquals(view.total_due, '$263.03')
  assertEquals(view.gst_percent, '5')
  assertEquals(view.notes, false)
  assertEquals(view.terms_and_conditions, false)
  assertEquals('paid' in view, false)
  assertEquals(view.voided, false)
  assertEquals(view.has_logo, true)
  assertEquals((view.lines as unknown[]).length, 2)
})
```
- Replace with:
```ts
Deno.test('buildView formats the values and shows sections only when set', () => {
  const view = buildView(input())
  assertEquals(view.invoice_number, 'TT-20261201-01')
  assertEquals(view.company_billing_name, '')
  assertEquals(view.total_due, '$263.03')
  assertEquals(view.gst_percent, '5')
  assertEquals(view.tip, false)
  assertEquals(view.total_hours, '3.5')
  assertEquals(view.notes, false)
  assertEquals(view.terms_and_conditions, false)
  assertEquals('paid' in view, false)
  assertEquals(view.voided, false)
  assertEquals(view.has_logo, true)
  assertEquals((view.lines as unknown[]).length, 2)
})

Deno.test('buildView sets company_billing_name only when issuer billingName is set', () => {
  const without = buildView(input())
  assertEquals(without.company_billing_name, '')
  const view = buildView(
    input({ issuer: { ...input().issuer, billingName: 'The Tidy Team Cleaning Inc.' } }),
  )
  assertEquals(view.company_name, 'The Tidy Team')
  assertEquals(view.company_billing_name, 'The Tidy Team Cleaning Inc.')
})

Deno.test('buildView formats tip when positive and maps line service details and hours', () => {
  const view = buildView(
    input({
      tip: 20,
      total: 283.03,
      totalHours: 3.5,
      lines: [
        {
          description: null,
          service_date: '2026-12-01',
          customer_name: 'Ellen Park',
          service_address: '9 Elm St, Calgary, AB',
          quantity: 3.5,
          unit_price: 30,
          amount: 105,
        },
      ],
    }),
  )
  assertEquals(view.tip, '$20.00')
  assertEquals(view.total_due, '$283.03')
  assertEquals(view.total_hours, '3.5')
  assertEquals((view.lines as Array<Record<string, string>>)[0], {
    position: '1',
    description: '',
    service_date: 'December 1, 2026',
    customer_name: 'Ellen Park',
    service_address: '9 Elm St, Calgary, AB',
    quantity: '3.5',
    hours: '3.5',
    unit_price: '$30.00',
    amount: '$105.00',
  })
})
```

2. Edit `supabase/functions/render-invoice/index.test.ts` (append at the end of the file, after line 546):
- Find (lines 539–546):
```ts
    const fallback = await handler(
      post({
        draft: {
          issued_by_company_id: ISSUER,
          client_id: null,
          bill_to_company_id: OTHER,
          variant: 'classic',
          invoice_date: '2026-12-01',
          lines: [],
        },
      }),
      db,
    )
    assertEquals((await fallback.json()).html, 'DEFAULT:Maids in Pink')
  },
)
```
- Replace with:
```ts
    const fallback = await handler(
      post({
        draft: {
          issued_by_company_id: ISSUER,
          client_id: null,
          bill_to_company_id: OTHER,
          variant: 'classic',
          invoice_date: '2026-12-01',
          lines: [],
        },
      }),
      db,
    )
    assertEquals((await fallback.json()).html, 'DEFAULT:Maids in Pink')
  },
)

Deno.test('a draft passes tip and line details through price_invoice_lines and buildView', async () => {
  const db = fakeDb(
    {
      invoice_templates: {
        template:
          '{{#lines}}[{{service_date}}|{{customer_name}}|{{service_address}}|{{hours}}|{{amount}}]{{/lines}}|H:{{total_hours}}|T:{{#tip}}{{tip}}{{/tip}}|D:{{total_due}}',
      },
      company_billing_details: { invoice_email: 'b@t.test' },
      companies: { name: 'Maids in Pink', contact_no: null },
    },
    {
      gst_percent: 5,
      subtotal: 120,
      gst_amount: 6,
      tip: 15,
      total: 141,
      total_hours: 4,
      lines: [
        {
          position: 1,
          description: null,
          service_date: '2026-11-10',
          customer_name: 'Wren Whitcombe',
          service_address: '12 Pine Rd',
          quantity: 4,
          unit_price: 30,
          amount: 120,
        },
      ],
    },
  )
  const res = await handler(
    post({
      draft: {
        issued_by_company_id: ISSUER,
        client_id: null,
        bill_to_company_id: '00000000-0000-0000-0000-0000000000b1',
        variant: 'classic',
        invoice_date: '2026-11-15',
        tip: 15,
        lines: [
          {
            service_date: '2026-11-10',
            customer_name: 'Wren Whitcombe',
            service_address: '12 Pine Rd',
            quantity: 4,
            unit_price: 30,
          },
        ],
      },
    }),
    db,
  )
  assertEquals(res.status, 200)
  assertEquals(
    (await res.json()).html,
    '[November 10, 2026|Wren Whitcombe|12 Pine Rd|4|$120.00]|H:4|T:$15.00|D:$141.00',
  )
})
```

3. Edit `supabase/functions/render-invoice/templates.test.ts`:
- Find (lines 82–84):
```ts
function rowCount(html: string): number {
  return html.match(/<td class="desc">/g)?.length ?? 0
}
```
- Replace with:
```ts
function rowCount(html: string): number {
  const tbody = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? ''
  return tbody.match(/<tr>/g)?.length ?? 0
}
```

- Find (lines 268–322):
```ts
Deno.test(
  'tidy-team-to-maids-in-pink renders with 1, 8, and 40 lines and optional sections',
  async () => {
    const page = await Deno.readTextFile(
      new URL('invoice_templates/tidy-team-to-maids-in-pink.html', SEEDS),
    )
    assert(!/paid|stamp/i.test(page), 'the template mentions paid or stamp')
    assert(!/<script|<link|<iframe|@import|\son[a-z]+=/i.test(page), 'disallowed tag or handler')

    const shortHtml = renderInvoice(
      page,
      input({
        billTo: { name: 'Maids in Pink', address: null, email: null, contactNo: null },
      }),
    )
    assert(!shortHtml.includes('{{') && !shortHtml.includes('}}'), 'a placeholder is left')
    assertEquals(rowCount(shortHtml), 1)
    assertStringIncludes(
      shortHtml,
      '<p class="inv-number"><strong>Invoice #:</strong> TT-20261201-01</p>',
    )
    const shortText = text(shortHtml)
    assertStringIncludes(shortText, 'Maids in Pink')
    assertStringIncludes(shortText, 'Payment is due upon receipt.')
    assertStringIncludes(shortText, 'Please reference invoice TT-20261201-01 with payment.')
    assertStringIncludes(shortText, 'Thank you for your business!')
    assertStringIncludes(shortText, 'regular-cleaning partner rate of $30.00')

    const draftHtml = renderInvoice(page, input({ invoiceNumber: null }))
    assertStringIncludes(
      draftHtml,
      '<p class="inv-number"><strong>Invoice #:</strong> Assigned on save</p>',
    )

    const fullHtml = renderInvoice(page, input(FULL))
    assertEquals(rowCount(fullHtml), 8)
    const fullText = text(fullHtml)
    assertStringIncludes(fullText, 'Gate code 1234.')
    assertStringIncludes(fullText, 'Payment within 14 days.')
    assert(
      !fullText.includes('regular-cleaning partner rate'),
      'default note shown with custom notes',
    )

    const voidHtml = renderInvoice(page, input({ lines: makeLines(40), voided: true }))
    assertEquals(rowCount(voidHtml), 40)
    assertMatch(voidHtml, /<p class="void">Void<\/p>/)
    assert(!text(voidHtml).includes('Payment is due upon receipt'), 'void invoice shows terms')
  },
)
```
- Replace with:
```ts
Deno.test(
  'tidy-team-to-maids-in-pink renders Date / Customer, Service Address, Hours, Total Manpower Hours, optional Tip, and Payment Terms',
  async () => {
    const page = await Deno.readTextFile(
      new URL('invoice_templates/tidy-team-to-maids-in-pink.html', SEEDS),
    )
    assert(!/paid|stamp/i.test(page), 'the template mentions paid or stamp')
    assert(!/<script|<link|<iframe|@import|\son[a-z]+=/i.test(page), 'disallowed tag or handler')
    assert(!page.includes('Qty'), 'Qty column is still present')
    assertStringIncludes(page, 'Date / Customer')
    assertStringIncludes(page, 'Service Address')
    assertStringIncludes(page, 'Hours')
    assertStringIncludes(page, 'Total Manpower Hours')

    const shortHtml = renderInvoice(
      page,
      input({
        billTo: { name: 'Maids in Pink', address: null, email: null, contactNo: null },
        lines: [
          {
            description: null,
            service_date: '2026-11-09',
            customer_name: 'Wren Whitcombe',
            service_address: '42 Oak Ave, Edmonton, AB',
            quantity: 6,
            unit_price: 30,
            amount: 180,
          },
        ],
        subtotal: 180,
        gstAmount: 9,
        total: 189,
        totalHours: 6,
      }),
    )
    assert(!shortHtml.includes('{{') && !shortHtml.includes('}}'), 'a placeholder is left')
    assertEquals(rowCount(shortHtml), 1)
    assertStringIncludes(
      shortHtml,
      '<p class="inv-number"><strong>Invoice #:</strong> TT-20261201-01</p>',
    )
    assertStringIncludes(shortHtml, '<div class="line-date">November 9, 2026</div>')
    assertStringIncludes(shortHtml, '<div class="line-customer">Wren Whitcombe</div>')
    const shortText = text(shortHtml)
    assertStringIncludes(shortText, 'Maids in Pink')
    assertStringIncludes(shortText, '42 Oak Ave, Edmonton, AB')
    assertStringIncludes(shortText, 'Total Manpower Hours 6')
    assert(!shortText.includes('Tip'), 'Tip row shown when tip is 0')
    assertStringIncludes(shortText, 'Payment is due upon receipt.')
    assertStringIncludes(shortText, 'Please reference invoice TT-20261201-01 with payment.')
    assertStringIncludes(shortText, 'Thank you for your business!')
    assertStringIncludes(shortText, 'regular-cleaning partner rate of $30.00')

    const withBillingNameHtml = renderInvoice(
      page,
      input({
        issuer: { ...input().issuer, billingName: 'The Tidy Team Cleaning Inc.' },
      }),
    )
    assertStringIncludes(text(withBillingNameHtml), 'The Tidy Team')
    assert(
      !text(withBillingNameHtml).includes('The Tidy Team Cleaning Inc.'),
      'Maids in Pink template must not show company_billing_details.name',
    )

    const withTipHtml = renderInvoice(
      page,
      input({
        tip: 25,
        total: 151,
        totalHours: 2,
      }),
    )
    assertStringIncludes(text(withTipHtml), 'Tip $25.00 TOTAL DUE $151.00')

    const draftHtml = renderInvoice(page, input({ invoiceNumber: null }))
    assertStringIncludes(
      draftHtml,
      '<p class="inv-number"><strong>Invoice #:</strong> Assigned on save</p>',
    )
    assertStringIncludes(
      text(draftHtml),
      'Payment is due upon receipt. Please reference invoice Assigned on save with payment.',
    )

    const fullHtml = renderInvoice(page, input(FULL))
    assertEquals(rowCount(fullHtml), 8)
    const fullText = text(fullHtml)
    assertStringIncludes(fullText, 'Gate code 1234.')
    assertStringIncludes(fullText, 'Payment within 14 days.')
    assert(
      !fullText.includes('regular-cleaning partner rate'),
      'default note shown with custom notes',
    )

    const voidHtml = renderInvoice(page, input({ lines: makeLines(40), voided: true }))
    assertEquals(rowCount(voidHtml), 40)
    assertMatch(voidHtml, /<p class="void">Void<\/p>/)
    assert(!text(voidHtml).includes('Payment is due upon receipt'), 'void invoice shows terms')
  },
)
```

- Also append a test in `templates.test.ts` (for all 4 `VARIANTS`) verifying optional `tip`:
  Find (lines 324–335):
```ts
for (const variant of VARIANTS) {
  Deno.test(`${variant}: omits the logo image when hasLogo is false`, async () => {
```
  Replace with:
```ts
for (const variant of VARIANTS) {
  Deno.test(
    `${variant}: shows company name bold above the issuer billingName when set`,
    async () => {
      const page = await readPage(variant)
      const html = renderInvoice(
        page,
        input({ issuer: { ...input().issuer, billingName: 'The Tidy Team Cleaning Inc.' } }),
      )
      assertStringIncludes(html, '<p class="sender">The Tidy Team</p>')
      assertStringIncludes(html, '<p>The Tidy Team Cleaning Inc.</p>')
      const shown = text(html)
      assert(
        shown.indexOf('The Tidy Team') < shown.indexOf('The Tidy Team Cleaning Inc.'),
        'the billing name is shown above the company name',
      )
      assert(
        !text(renderInvoice(page, input())).includes('The Tidy Team Cleaning Inc.'),
        'the billing name line is hidden when unset',
      )
    },
  )

  Deno.test(`${variant}: shows tip only when greater than zero`, async () => {
    const page = await readPage(variant)
    assert(!text(renderInvoice(page, input({ tip: 0 }))).includes('Tip'))
    const withTip = text(renderInvoice(page, input({ tip: 15, total: 141 })))
    assertStringIncludes(withTip, 'Tip $15.00')
  })

  Deno.test(`${variant}: omits the logo image when hasLogo is false`, async () => {
```

#### Step 11. Phase 2 Gate

```bash
pnpm db:reset && pnpm test:db && pnpm test:fn
```

**Expect:** All pgTAP tests and all Deno tests (`view.test.ts`, `index.test.ts`, `templates.test.ts`) pass with 0 failures.

---

### Phase 3: Shared prefill, invoice form, show page, tests, and docs

#### Step 12. Add `scheduleIsoDate` to `src/shared/time-zone/timeZone.ts`

Edit `src/shared/time-zone/timeZone.ts`:
- Find (lines 25–29):
```ts
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? ''
  return `${part('weekday')} ${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')} ${part('dayPeriod')}`
}
```
- Replace with:
```ts
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? ''
  return `${part('weekday')} ${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')} ${part('dayPeriod')}`
}

/** Formats a timestamptz string as YYYY-MM-DD in the given IANA zone. */
export function scheduleIsoDate(schedule: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(schedule))
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}
```

#### Step 13. Replace `src/shared/invoice-prefill/invoicePrefill.ts`

Write `src/shared/invoice-prefill/invoicePrefill.ts` with exact content:

```ts
// The values a Create invoice link may carry, so another page (Done cleaning job(s) or a client row)
// can open the form prefilled. They travel as URL search params, so refresh and Back keep them.
// Pure. Params: issuer, client, billTo, billToCompany, description, amount, serviceDate,
// customerName, serviceAddress, lines, jobs, replaceDrafts. Never throws.
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { DEFAULT_TIME_ZONE, formatSchedule, scheduleIsoDate } from '@/shared/time-zone/timeZone'
import { isUuid, readList, writeList } from '@/shared/url/urlParams'

/** The longest item description or address the invoice form accepts. */
const MAX_DESCRIPTION_LENGTH = 500
const MAX_CUSTOMER_NAME_LENGTH = 200
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export interface InvoicePrefillLine {
  description: string
  amount?: number
  serviceDate?: string
  customerName?: string
  serviceAddress?: string
}

export interface InvoicePrefill {
  /** The company that issues the invoice (profiles.company_id or fallback). */
  issuerId?: string
  /** Whether the invoice bills a client or a company. */
  billToKind?: 'client' | 'company'
  /** Who is billed when `billToKind` is `'client'` (cleaning_jobs.client_id). */
  clientId?: string
  /** Who is billed when `billToKind` is `'company'` (e.g. a parent company we subcontract for). */
  billToCompanyId?: string
  /** Single line description (used when `lines` has at most 1 item). */
  description?: string
  /** Single line unit price (used when `lines` has at most 1 item). */
  amount?: number
  /** Single line service date YYYY-MM-DD (used when `lines` has at most 1 item). */
  serviceDate?: string
  /** Single line customer name (used when `lines` has at most 1 item). */
  customerName?: string
  /** Single line service address (used when `lines` has at most 1 item). */
  serviceAddress?: string
  /** Multiple prefilled lines (used when invoicing multiple jobs at once). */
  lines?: InvoicePrefillLine[]
  /** Cleaning job IDs that this invoice covers (stored in invoice_cleaning_jobs on save). */
  cleaningJobIds?: string[]
  /** Draft invoice IDs to discard (void) atomically when this new invoice is saved. */
  replaceDraftIds?: string[]
  /** Optional draft invoice numbers matching `replaceDraftIds` for display in the form alert. */
  replaceDraftNumbers?: string[]
}

/** Minimal cleaning job shape needed to prefill an invoice URL and job labels. */
export interface InvoiceJobPrefillSource {
  id: string
  company_id: string
  client_id: string
  client_name?: string | null
  address?: string | null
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

function parseIsoDate(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  return ISO_DATE_PATTERN.test(trimmed) ? trimmed : undefined
}

function cleanText(raw: unknown, maxLength: number): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim().slice(0, maxLength)
  return trimmed === '' ? undefined : trimmed
}

function normalizeLine(line: InvoicePrefillLine): InvoicePrefillLine | null {
  const description = line.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
  const amount = parseAmount(line.amount)
  const serviceDate = parseIsoDate(line.serviceDate)
  const customerName = cleanText(line.customerName, MAX_CUSTOMER_NAME_LENGTH)
  const serviceAddress = cleanText(line.serviceAddress, MAX_DESCRIPTION_LENGTH)
  if (
    description === '' &&
    amount === undefined &&
    serviceDate === undefined &&
    customerName === undefined &&
    serviceAddress === undefined
  ) {
    return null
  }
  return {
    description,
    ...(amount !== undefined ? { amount } : {}),
    ...(serviceDate !== undefined ? { serviceDate } : {}),
    ...(customerName !== undefined ? { customerName } : {}),
    ...(serviceAddress !== undefined ? { serviceAddress } : {}),
  }
}

function parseLinesParam(raw: string | null): InvoicePrefillLine[] | undefined {
  if (!raw) return undefined
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return undefined
    const valid = parsed.flatMap((item) => {
      if (typeof item !== 'object' || item === null) return []
      const record = item as {
        description?: unknown
        amount?: unknown
        serviceDate?: unknown
        customerName?: unknown
        serviceAddress?: unknown
      }
      const normalized = normalizeLine({
        description: typeof record.description === 'string' ? record.description : '',
        amount: record.amount as number | undefined,
        serviceDate: record.serviceDate as string | undefined,
        customerName: record.customerName as string | undefined,
        serviceAddress: record.serviceAddress as string | undefined,
      })
      return normalized ? [normalized] : []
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
    const serviceDate = single?.serviceDate ?? parseIsoDate(prefill.serviceDate)
    const customerName =
      single?.customerName ?? cleanText(prefill.customerName, MAX_CUSTOMER_NAME_LENGTH)
    const serviceAddress =
      single?.serviceAddress ?? cleanText(prefill.serviceAddress, MAX_DESCRIPTION_LENGTH)
    if (description !== '') params.set('description', description)
    if (amount !== undefined && Number.isFinite(amount) && amount >= 0) {
      params.set('amount', String(amount))
    }
    if (serviceDate !== undefined) params.set('serviceDate', serviceDate)
    if (customerName !== undefined) params.set('customerName', customerName)
    if (serviceAddress !== undefined) params.set('serviceAddress', serviceAddress)
  }

  const jobs = [...new Set((prefill.cleaningJobIds ?? []).filter(isUuid))]
  writeList(params, 'jobs', jobs)
  const replaceDrafts = [...new Set((prefill.replaceDraftIds ?? []).filter(isUuid))]
  writeList(params, 'replaceDrafts', replaceDrafts)
  const draftNumbers = [
    ...new Set((prefill.replaceDraftNumbers ?? []).map((n) => n.trim()).filter((n) => n !== '')),
  ]
  writeList(params, 'replaceDraftNumbers', draftNumbers)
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
  const serviceDate = parseIsoDate(params.get('serviceDate'))
  const customerName = cleanText(params.get('customerName'), MAX_CUSTOMER_NAME_LENGTH)
  const serviceAddress = cleanText(params.get('serviceAddress'), MAX_DESCRIPTION_LENGTH)
  const lines = parseLinesParam(params.get('lines'))
  const jobs = readList(params, 'jobs', isUuid)
  const replaceDrafts = readList(params, 'replaceDrafts', isUuid)
  const replaceDraftNumbers = readList(params, 'replaceDraftNumbers', (item) => item.trim() !== '')
  return {
    issuerId: issuer !== null && isUuid(issuer) ? issuer : undefined,
    billToKind,
    clientId: client !== null && isUuid(client) ? client : undefined,
    billToCompanyId: billToCompany !== null && isUuid(billToCompany) ? billToCompany : undefined,
    description: description === '' ? undefined : description,
    amount: parseAmount(params.get('amount')),
    serviceDate,
    customerName,
    serviceAddress,
    lines,
    cleaningJobIds: jobs.length > 0 ? jobs : undefined,
    replaceDraftIds: replaceDrafts.length > 0 ? replaceDrafts : undefined,
    ...(replaceDraftNumbers.length > 0 ? { replaceDraftNumbers } : {}),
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
  /** The signed-in user's company (profiles.company_id), used to prefill Issued by. */
  userCompanyId?: string | null
  /** Parent company ids that `userCompanyId` works for as a subcontractor. */
  worksForCompanyIds?: readonly string[]
  /** Preferred IANA time zone for extracting each job's service date. */
  timeZone?: string
}

/**
 * Builds `/invoices/create?...` prefilled from one or more cleaning jobs within the same company.
 * Returns `'/invoices/create'` (or `'/invoices/create?issuer=...'` if userCompanyId is set) when
 * jobs span multiple companies. When the user's company works for the jobs' company, bills that
 * parent company; otherwise bills the client (if all jobs share one client) or leaves company blank.
 */
export function buildCreateInvoiceUrlFromJobs(
  jobs: readonly InvoiceJobPrefillSource[],
  options: BuildJobInvoiceUrlOptions = {},
): string {
  const first = jobs[0]
  const explicitNoCompany = options.userCompanyId === null
  const userCompanyId = options.userCompanyId ?? undefined
  if (!first) {
    const params = buildInvoicePrefillParams({ issuerId: userCompanyId })
    const query = params.toString()
    return query === '' ? '/invoices/create' : `/invoices/create?${query}`
  }

  const allSameCompany = jobs.every((job) => job.company_id === first.company_id)
  if (!allSameCompany) {
    const params = buildInvoicePrefillParams({ issuerId: userCompanyId })
    const query = params.toString()
    return query === '' ? '/invoices/create' : `/invoices/create?${query}`
  }

  const allSameClient = jobs.every((job) => job.client_id === first.client_id)
  const billParentCompany = Boolean(options.worksForCompanyIds?.includes(first.company_id))
  const issuerId = explicitNoCompany ? undefined : (userCompanyId ?? first.company_id)
  const timeZone = options.timeZone ?? DEFAULT_TIME_ZONE

  const params = buildInvoicePrefillParams({
    issuerId,
    billToKind: billParentCompany ? 'company' : allSameClient ? 'client' : 'company',
    clientId: !billParentCompany && allSameClient ? first.client_id : undefined,
    billToCompanyId: billParentCompany ? first.company_id : undefined,
    lines: jobs.map((job) => ({
      description: jobInvoiceLineDescription(job),
      amount: job.rate,
      ...(job.schedule ? { serviceDate: scheduleIsoDate(job.schedule, timeZone) } : {}),
      ...(job.client_name?.trim() ? { customerName: job.client_name.trim() } : {}),
      ...(job.address?.trim() ? { serviceAddress: job.address.trim() } : {}),
    })),
    cleaningJobIds: jobs.map((job) => job.id),
  })
  const query = params.toString()
  return query === '' ? '/invoices/create' : `/invoices/create?${query}`
}

/**
 * Builds `/invoices/create?...` for a client with no selected Done jobs (e.g. blank invoice from
 * Clients list). Bills the parent company when the user's company works for `clientCompanyId`.
 */
export function buildCreateInvoiceUrlForClient(
  clientId: string,
  clientCompanyId: string,
  options: BuildJobInvoiceUrlOptions = {},
): string {
  const explicitNoCompany = options.userCompanyId === null
  const userCompanyId = options.userCompanyId ?? undefined
  const billParentCompany = Boolean(options.worksForCompanyIds?.includes(clientCompanyId))
  const params = buildInvoicePrefillParams({
    issuerId: explicitNoCompany ? undefined : (userCompanyId ?? clientCompanyId),
    billToKind: billParentCompany ? 'company' : 'client',
    clientId: billParentCompany ? undefined : clientId,
    billToCompanyId: billParentCompany ? clientCompanyId : undefined,
  })
  const query = params.toString()
  return query === '' ? '/invoices/create' : `/invoices/create?${query}`
}

/** Human-readable job labels keyed by job id for the multi-job ExistingInvoicesModal column. */
export function buildInvoiceJobLabels(
  jobs: readonly Pick<InvoiceJobPrefillSource, 'id' | 'schedule' | 'rate' | 'client_name'>[],
  timeZone: string,
): Record<string, string> {
  const labels: Record<string, string> = {}
  for (const job of jobs) {
    const clientPart = job.client_name ? ` — ${job.client_name}` : ''
    labels[job.id] = job.schedule
      ? `${formatSchedule(job.schedule, timeZone)}${clientPart} (${formatCad(job.rate)})`
      : `${job.client_name ? `${job.client_name} ` : ''}(${formatCad(job.rate)})`
  }
  return labels
}
```

#### Step 14. Update job prefill sources (`CleaningJobList`, `CleaningJobShow`, `fetchDoneJobsForClient`, `ClientList`, `fetchInvoiceJobOptions`)

1. Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:
- Find (lines 732–737):
```tsx
                        void invoiceCheck.checkAndProceed({
                          cleaningJobIds: [record.id],
                          createUrl: invoiceCreateUrl(record, jobPrefillOptions),
                          jobLabels: buildInvoiceJobLabels([record], timeZone),
                        })
```
- Replace with:
```tsx
                        void invoiceCheck.checkAndProceed({
                          cleaningJobIds: [record.id],
                          createUrl: invoiceCreateUrl(record, { ...jobPrefillOptions, timeZone }),
                          jobLabels: buildInvoiceJobLabels([record], timeZone),
                        })
```
- Find (lines 809–820):
```tsx
                    onClick={() => {
                      void invoiceCheck.checkAndProceed({
                        cleaningJobIds: selectedJobIds,
                        createUrl: invoiceCreateUrl(selectedJobs, jobPrefillOptions),
                        buildUrlForJobIds: (ids) =>
                          invoiceCreateUrl(
                            selectedJobs.filter((item) => ids.includes(item.id)),
                            jobPrefillOptions,
                          ),
                        jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
                      })
                    }}
```
- Replace with:
```tsx
                    onClick={() => {
                      const opts = { ...jobPrefillOptions, timeZone }
                      void invoiceCheck.checkAndProceed({
                        cleaningJobIds: selectedJobIds,
                        createUrl: invoiceCreateUrl(selectedJobs, opts),
                        buildUrlForJobIds: (ids) =>
                          invoiceCreateUrl(
                            selectedJobs.filter((item) => ids.includes(item.id)),
                            opts,
                          ),
                        jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
                      })
                    }}
```

2. Edit `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`:
- Find (lines 122–138):
```tsx
              void invoiceCheck.checkAndProceed({
                cleaningJobIds: [job.id],
                createUrl: invoiceCreateUrl(
                  {
                    id: job.id,
                    company_id: job.clients.company_id,
                    client_id: job.client_id,
                    description: job.description ?? '',
                    rate: job.rate,
                    cleaning_types: job.cleaning_job_cleaning_types.flatMap((row) =>
                      row.cleaning_types ? [row.cleaning_types] : [],
                    ),
                  },
                  jobPrefillOptions,
                ),
```
- Replace with:
```tsx
              void invoiceCheck.checkAndProceed({
                cleaningJobIds: [job.id],
                createUrl: invoiceCreateUrl(
                  {
                    id: job.id,
                    company_id: job.clients.company_id,
                    client_id: job.client_id,
                    client_name: job.clients.name,
                    address: address.data ?? null,
                    schedule: job.schedule,
                    description: job.description ?? '',
                    rate: job.rate,
                    cleaning_types: job.cleaning_job_cleaning_types.flatMap((row) =>
                      row.cleaning_types ? [row.cleaning_types] : [],
                    ),
                  },
                  { ...jobPrefillOptions, timeZone },
                ),
```

3. Replace `src/features/clients/api/fetchDoneJobsForClient.ts`:
```ts
import { billingAddressSummary, type AddressParts } from '@/shared/company/billingAddress'
import type { InvoiceJobPrefillSource } from '@/shared/invoice-prefill/invoicePrefill'
import type { AppSupabaseClient } from '@/shared/supabase'

/** Fixed ID of the Done status (supabase/seeds/04_cleaning_statuses.sql). */
const DONE_STATUS_ID = '10000000-0000-0000-0000-000000000004'

const DONE_JOBS_SELECT =
  'id, schedule, rate, description, client_id, clients(name), ' +
  'properties(address_line_1, address_line_2, city, province_state, postal_code, country_code), ' +
  'cleaning_job_cleaning_types(cleaning_types(name))'

interface RawDoneJob {
  id: string
  schedule: string
  rate: number
  description: string
  client_id: string
  clients?: { name: string } | null
  properties?: AddressParts | null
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

  return (data as unknown as RawDoneJob[]).map((row) => ({
    id: row.id,
    company_id: companyId,
    client_id: row.client_id,
    client_name: row.clients?.name ?? null,
    address: billingAddressSummary(row.properties),
    description: row.description,
    rate: row.rate,
    schedule: row.schedule,
    cleaning_types: row.cleaning_job_cleaning_types.flatMap((link) =>
      link.cleaning_types ? [link.cleaning_types] : [],
    ),
  }))
}
```

4. Edit `src/features/clients/pages/ClientList.tsx`:
- Find (lines 360–368):
```tsx
        onCreateForJobs={(selectedJobs) => {
          setPickerState(null)
          const selectedIds = selectedJobs.map((job) => job.id)
          void invoiceCheck.checkAndProceed({
            cleaningJobIds: selectedIds,
            createUrl: buildCreateInvoiceUrlFromJobs(selectedJobs),
            buildUrlForJobIds: (ids) =>
              buildCreateInvoiceUrlFromJobs(selectedJobs.filter((job) => ids.includes(job.id))),
            jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
          })
        }}
```
- Replace with:
```tsx
        onCreateForJobs={(selectedJobs) => {
          setPickerState(null)
          const selectedIds = selectedJobs.map((job) => job.id)
          const opts = { ...jobPrefillOptions, timeZone }
          void invoiceCheck.checkAndProceed({
            cleaningJobIds: selectedIds,
            createUrl: buildCreateInvoiceUrlFromJobs(selectedJobs, opts),
            buildUrlForJobIds: (ids) =>
              buildCreateInvoiceUrlFromJobs(
                selectedJobs.filter((job) => ids.includes(job.id)),
                opts,
              ),
            jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
          })
        }}
```

5. Replace `src/features/invoices/api/fetchInvoiceJobOptions.ts`:
```ts
import { throwIfError } from '@/features/invoices/utils/rpcError'
import { billingAddressSummary, type AddressParts } from '@/shared/company/billingAddress'
import { fetchInvoicesForCleaningJobs } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import type { AppSupabaseClient } from '@/shared/supabase'

/** Fixed ID of the Done status (supabase/seeds/04_cleaning_statuses.sql). */
const DONE_STATUS_ID = '10000000-0000-0000-0000-000000000004'

export interface InvoiceJobOption {
  id: string
  schedule: string
  rate: number
  description: string
  client_id: string
  client_name: string | null
  address: string | null
  cleaning_types: { name: string }[]
  existing_invoice: {
    id: string
    invoice_number: string
    status_id: string
    status_name: string
  } | null
}

interface QueryOptions {
  billToKind: 'client' | 'company'
  clientId: string | undefined
  billToCompanyId: string | undefined
  selectedIds: readonly string[]
}

const JOB_OPTION_SELECT =
  'id, schedule, rate, description, client_id, clients!inner(name, company_id), ' +
  'properties(address_line_1, address_line_2, city, province_state, postal_code, country_code), ' +
  'cleaning_job_cleaning_types(cleaning_types(name))'

interface RawJobOption {
  id: string
  schedule: string
  rate: number
  description: string
  client_id: string
  clients: { name: string; company_id?: string } | null
  properties?: AddressParts | null
  cleaning_job_cleaning_types?: { cleaning_types: { name: string } | null }[]
}

function mapRow(
  row: RawJobOption,
  existing: InvoiceJobOption['existing_invoice'],
): InvoiceJobOption {
  return {
    id: row.id,
    schedule: row.schedule,
    rate: row.rate,
    description: row.description,
    client_id: row.client_id,
    client_name: row.clients?.name ?? null,
    address: billingAddressSummary(row.properties),
    cleaning_types: (row.cleaning_job_cleaning_types ?? []).flatMap((link) =>
      link.cleaning_types ? [link.cleaning_types] : [],
    ),
    existing_invoice: existing,
  }
}

/**
 * Loads selectable Done cleaning jobs for the Invoice form's Cleaning jobs picker (scoped to the
 * billed client or billed company), plus any already-linked `selectedIds` and their invoice status.
 */
export async function fetchInvoiceJobOptions(
  client: AppSupabaseClient,
  options: QueryOptions,
): Promise<InvoiceJobOption[]> {
  let baseQuery = client
    .from('cleaning_jobs')
    .select(JOB_OPTION_SELECT)
    .eq('cleaning_status_id', DONE_STATUS_ID)
    .order('schedule', { ascending: false })
    .limit(100)

  if (options.billToKind === 'client' && options.clientId) {
    baseQuery = baseQuery.eq('client_id', options.clientId)
  } else if (options.billToKind === 'company' && options.billToCompanyId) {
    baseQuery = baseQuery.eq('clients.company_id', options.billToCompanyId)
  }

  const { data: primaryRows, error } = await baseQuery
  throwIfError(error)

  const rawById = new Map<string, RawJobOption>()
  for (const row of primaryRows as unknown as RawJobOption[]) {
    rawById.set(row.id, row)
  }

  const missingIds = [...new Set(options.selectedIds)].filter((id) => !rawById.has(id))
  if (missingIds.length > 0) {
    const { data: extraRows, error: extraError } = await client
      .from('cleaning_jobs')
      .select(JOB_OPTION_SELECT)
      .in('id', missingIds)
    throwIfError(extraError)
    for (const row of extraRows as unknown as RawJobOption[]) {
      rawById.set(row.id, row)
    }
  }

  const allIds = [...rawById.keys()]
  const invoiceByJob = new Map<string, InvoiceJobOption['existing_invoice']>()
  if (allIds.length > 0) {
    const existing = await fetchInvoicesForCleaningJobs(client, allIds)
    for (const inv of existing) {
      for (const jobId of inv.cleaning_job_ids) {
        const current = invoiceByJob.get(jobId)
        if (
          !current ||
          (current.status_id === DRAFT_STATUS_ID && inv.status_id !== DRAFT_STATUS_ID)
        ) {
          invoiceByJob.set(jobId, {
            id: inv.id,
            invoice_number: inv.invoice_number,
            status_id: inv.status_id,
            status_name: inv.status_name,
          })
        }
      }
    }
  }

  return [...rawById.values()]
    .map((row) => mapRow(row, invoiceByJob.get(row.id) ?? null))
    .sort((a, b) => b.schedule.localeCompare(a.schedule))
}
```

#### Step 14b. Update Companies feature (`billingForm.ts`, `BillingDetailsFields.tsx`, `saveCompany.ts`)

1. Edit `src/features/companies/utils/billingForm.ts`:
- Find (lines 1–10):
```ts
/** The text columns of company_billing_details that the company form shows. */
export const BILLING_TEXT_FIELDS = [
  'invoice_email',
  'address_line_1',
  'address_line_2',
  'city',
  'province_state',
  'postal_code',
  'country_code',
] as const
```
- Replace with:
```ts
/** The text columns of company_billing_details that the company form shows. */
export const BILLING_TEXT_FIELDS = [
  'name',
  'invoice_email',
  'address_line_1',
  'address_line_2',
  'city',
  'province_state',
  'postal_code',
  'country_code',
] as const
```

2. Edit `src/features/companies/components/BillingDetailsFields.tsx`:
- Find (lines 16–30):
```tsx
      <Divider orientation="left">Billing and address</Divider>
      <Row gutter={16}>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="Invoice email"
            name={[B, 'invoice_email']}
            rules={REQUIRED('Invoice email')}
          >
            <Input />
          </Form.Item>
        </Col>
```
- Replace with:
```tsx
      <Divider orientation="left">Billing and address</Divider>
      <Row gutter={16}>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="Billing name"
            name={[B, 'name']}
            rules={[{ max: 200, message: 'Keep it under 200 characters' }]}
          >
            <Input placeholder="Optional" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="Invoice email"
            name={[B, 'invoice_email']}
            rules={REQUIRED('Invoice email')}
          >
            <Input />
          </Form.Item>
        </Col>
```

3. Edit `src/features/companies/api/saveCompany.ts`:
- Find (lines 41–49):
```ts
    p_postal_code: billing.postal_code ?? undefined,
    p_country_code: billing.country_code ?? undefined,
    p_subcontractor_ids: input.subcontractorIds ?? undefined,
  })
```
- Replace with:
```ts
    p_postal_code: billing.postal_code ?? undefined,
    p_country_code: billing.country_code ?? undefined,
    p_subcontractor_ids: input.subcontractorIds ?? undefined,
    p_billing_name: billing.name ?? undefined,
  })
```

#### Step 15. Update invoice API and form helpers

1. Edit `src/features/invoices/api/renderInvoice.ts`:
- Find (lines 4–26):
```ts
/** One line of an unsaved invoice, as the form holds it. */
export interface InvoiceLineInput {
  description: string
  quantity: number
  unit_price: number
}

/** An unsaved invoice for the live preview. Exactly one of client_id and bill_to_company_id is set. */
export interface RenderDraft {
  issued_by_company_id: string
  client_id: string | null
  bill_to_company_id: string | null
  variant: string
  /** `YYYY-MM-DD` */
  invoice_date: string
  due_date: string | null
  notes: string | null
  terms_and_conditions: string | null
  /** An edited draft's number, shown in place of the draft's empty number; display only. */
  invoice_number?: string
  lines: InvoiceLineInput[]
}
```
- Replace with:
```ts
/** One line of an unsaved invoice, as the form holds it. */
export interface InvoiceLineInput {
  description: string | null
  service_date?: string | null
  customer_name?: string | null
  service_address?: string | null
  quantity: number
  unit_price: number
}

/** An unsaved invoice for the live preview. Exactly one of client_id and bill_to_company_id is set. */
export interface RenderDraft {
  issued_by_company_id: string
  client_id: string | null
  bill_to_company_id: string | null
  variant: string
  /** `YYYY-MM-DD` */
  invoice_date: string
  due_date: string | null
  notes: string | null
  terms_and_conditions: string | null
  tip?: number
  /** An edited draft's number, shown in place of the draft's empty number; display only. */
  invoice_number?: string
  lines: InvoiceLineInput[]
}
```

2. Edit `src/features/invoices/api/saveInvoice.ts`:
- Find (lines 22–54):
```ts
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
- Replace with:
```ts
  termsAndConditions: string | null
  tip?: number
  lines: InvoiceLineInput[]
  /** Cleaning jobs covered by this invoice; null leaves existing links unchanged. */
  cleaningJobIds?: string[] | null
  /** Draft invoice IDs to discard (void) atomically when creating this invoice. */
  replaceDraftIds?: string[] | null
}

/**
 * Calls save_invoice: creates a draft (the database gives it its number) or replaces a draft's dates,
 * notes, terms and conditions, tip and lines, compare-and-set on updated_at (40001 when it changed).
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
    p_tip: input.tip ?? 0,
  }
```

3. Edit `src/features/invoices/api/fetchInvoice.ts`:
- Find (lines 9–31):
```ts
const INVOICE_SELECT =
  '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant, company_billed_to_id), ' +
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
```
- Replace with:
```ts
const INVOICE_SELECT =
  '*, invoice_lines(position, description, service_date, customer_name, service_address, quantity, unit_price), invoice_templates(variant, company_billed_to_id), ' +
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
    | 'position'
    | 'description'
    | 'service_date'
    | 'customer_name'
    | 'service_address'
    | 'quantity'
    | 'unit_price'
  >[]
```

4. Replace `src/features/invoices/utils/invoiceForm.ts`:
```ts
// The Create and Edit invoice form: its values, its defaults, and how they become the render-invoice
// draft and the save_invoice input. Pure: no database calls, and no money is computed here.
import dayjs, { type Dayjs } from 'dayjs'
import type { InvoiceLineInput, RenderDraft } from '@/features/invoices/api/renderInvoice'
import type { SaveInvoiceInput } from '@/features/invoices/api/saveInvoice'
import { toIsoDate } from '@/features/invoices/utils/invoiceFormat'

/**
 * The notes a new invoice starts with, editable before Save. The Tidy Team templates print the
 * same wording when an invoice has no notes (see supabase/seeds/invoice_templates/).
 */
export const DEFAULT_INVOICE_NOTES =
  'It was great doing business with you!\n\nBusiness No.: 750172363\nLicense No.: 750172363-RT0001'

/**
 * The terms and conditions a new invoice starts with, editable before Save. The Tidy Team
 * templates print the same sentence when an invoice has none.
 */
export const DEFAULT_INVOICE_TERMS = 'Please make the payment by the due date.'

export interface InvoiceLineValues {
  description?: string
  service_date?: Dayjs | null
  customer_name?: string
  service_address?: string
  quantity?: number | null
  unit_price?: number | null
}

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
  tip?: number | null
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
    tip: null,
    notes: DEFAULT_INVOICE_NOTES,
    terms_and_conditions: DEFAULT_INVOICE_TERMS,
    lines: [
      {
        description: '',
        service_date: null,
        customer_name: '',
        service_address: '',
        quantity: 1,
        unit_price: null,
      },
    ],
  }
}

function trimmedOrNull(text: string | undefined): string | null {
  const trimmed = text?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

function mapLineInput(line: InvoiceLineValues | undefined): InvoiceLineInput {
  return {
    description: trimmedOrNull(line?.description),
    service_date: line?.service_date ? toIsoDate(line.service_date) : null,
    customer_name: trimmedOrNull(line?.customer_name),
    service_address: trimmedOrNull(line?.service_address),
    quantity: line?.quantity ?? 0,
    unit_price: line?.unit_price ?? 0,
  }
}

/** A line the database will accept: a description or service detail, quantity above 0, price >= 0. */
function completeLine(line: InvoiceLineValues | undefined): InvoiceLineInput | null {
  const mapped = mapLineInput(line)
  const hasText =
    mapped.description !== null ||
    mapped.service_date !== null ||
    mapped.customer_name !== null ||
    mapped.service_address !== null
  if (!hasText || line?.quantity == null || mapped.quantity <= 0) return null
  if (line?.unit_price == null || mapped.unit_price < 0) return null
  return mapped
}

function billTo(values: InvoiceFormValues) {
  return values.bill_to_kind === 'client'
    ? { client_id: values.client_id ?? null, bill_to_company_id: null }
    : { client_id: null, bill_to_company_id: values.bill_to_company_id ?? null }
}

/**
 * The draft the live preview sends to render-invoice, or null while the form cannot be previewed
 * yet (no issuer, no bill-to, no style, no date or no complete line). Incomplete lines are left out
 * of the preview; Save checks every line.
 */
export function toDraft(
  values: InvoiceFormValues | undefined,
  invoiceNumber?: string,
): RenderDraft | null {
  if (!values?.issued_by_company_id || !values.variant || !values.invoice_date) return null
  const who = billTo(values)
  if (!who.client_id && !who.bill_to_company_id) return null
  if (values.tip != null && values.tip < 0) return null
  const lines = (values.lines ?? []).flatMap((line) => {
    const complete = completeLine(line)
    return complete ? [complete] : []
  })
  if (lines.length === 0) return null
  return {
    issued_by_company_id: values.issued_by_company_id,
    ...who,
    variant: values.variant,
    invoice_date: toIsoDate(values.invoice_date),
    due_date: values.due_date ? toIsoDate(values.due_date) : null,
    notes: trimmedOrNull(values.notes),
    terms_and_conditions: trimmedOrNull(values.terms_and_conditions),
    tip: values.tip ?? 0,
    ...(invoiceNumber ? { invoice_number: invoiceNumber } : {}),
    lines,
  }
}

/**
 * The save_invoice input for validated form values. `templateId` is the current template of the
 * chosen style; `invoiceId` and `expectedUpdatedAt` are null for a new invoice.
 */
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
    tip: values.tip ?? 0,
    cleaningJobIds: values.cleaning_job_ids ?? [],
    replaceDraftIds: target.replaceDraftIds ?? null,
    lines: (values.lines ?? []).map((line) => mapLineInput(line)),
  }
}
```

5. Replace `src/features/invoices/utils/invoicePrefill.ts`:
```ts
// Turns a Create invoice prefill into the invoice form's starting values. Pure.
import dayjs from 'dayjs'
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
  const hasSingleExtras =
    prefill.serviceDate !== undefined ||
    prefill.customerName !== undefined ||
    prefill.serviceAddress !== undefined
  const prefillLines =
    prefill.lines && prefill.lines.length > 0
      ? prefill.lines.map((line) => ({
          description: line.description.trim(),
          service_date: line.serviceDate ? dayjs(line.serviceDate) : null,
          customer_name: line.customerName ?? '',
          service_address: line.serviceAddress ?? '',
          quantity: 1,
          unit_price: line.amount ?? null,
        }))
      : description !== '' || amount !== undefined || hasSingleExtras
        ? [
            {
              description,
              service_date: prefill.serviceDate ? dayjs(prefill.serviceDate) : null,
              customer_name: prefill.customerName ?? '',
              service_address: prefill.serviceAddress ?? '',
              quantity: 1,
              unit_price: amount ?? null,
            },
          ]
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

6. Replace `src/features/invoices/utils/invoiceToFormValues.ts`:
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
    tip: invoice.tip > 0 ? invoice.tip : null,
    notes: invoice.notes ?? '',
    terms_and_conditions: invoice.terms_and_conditions ?? '',
    lines: [...invoice.invoice_lines]
      .sort((a, b) => a.position - b.position)
      .map((line) => ({
        description: line.description ?? '',
        service_date: line.service_date ? dayjs(line.service_date) : null,
        customer_name: line.customer_name ?? '',
        service_address: line.service_address ?? '',
        quantity: line.quantity,
        unit_price: line.unit_price,
      })),
  }
}
```

#### Step 16. Update `src/features/invoices/components/InvoiceForm.tsx` and `src/features/invoices/pages/InvoiceShow.tsx`

1. Edit `src/features/invoices/components/InvoiceForm.tsx`:

- Find (lines 20–21):
```tsx
import type { Dayjs } from 'dayjs'
```
- Replace with:
```tsx
import dayjs, { type Dayjs } from 'dayjs'
```

- Find (lines 47–49):
```tsx
import { formatSchedule } from '@/shared/time-zone/timeZone'
```
- Replace with:
```tsx
import { formatSchedule, scheduleIsoDate } from '@/shared/time-zone/timeZone'
```

- Find (lines 177–190):
```tsx
  const syncItemsFromJobs = () => {
    const selectedJobs = (jobOptions.data ?? []).filter((job) => selectedJobIds.includes(job.id))
    if (selectedJobs.length === 0) return
    form.setFieldValue(
      'lines',
      selectedJobs.map((job) => ({
        description: jobInvoiceLineDescription(job),
        quantity: 1,
        unit_price: job.rate,
      })),
    )
    setDirty(true)
  }
```
- Replace with:
```tsx
  const syncItemsFromJobs = () => {
    const selectedJobs = (jobOptions.data ?? []).filter((job) => selectedJobIds.includes(job.id))
    if (selectedJobs.length === 0) return
    form.setFieldValue(
      'lines',
      selectedJobs.map((job) => ({
        description: jobInvoiceLineDescription(job),
        service_date: dayjs(scheduleIsoDate(job.schedule, timeZone)),
        customer_name: job.client_name ?? '',
        service_address: job.address ?? '',
        quantity: 1,
        unit_price: job.rate,
      })),
    )
    setDirty(true)
  }
```

- Find (lines 413–418):
```tsx
          {details ? (
            <Descriptions size="small" column={1} style={{ marginBottom: 16 }}>
              <Descriptions.Item label="Address">
                {billingAddressSummary(details) ?? 'Not set'}
              </Descriptions.Item>
```
- Replace with:
```tsx
          {details ? (
            <Descriptions size="small" column={1} style={{ marginBottom: 16 }}>
              {details.name?.trim() ? (
                <Descriptions.Item label="Billing name">{details.name}</Descriptions.Item>
              ) : null}
              <Descriptions.Item label="Address">
                {billingAddressSummary(details) ?? 'Not set'}
              </Descriptions.Item>
```

- Find (lines 629–739):
```tsx
            <Form.Item
              name="due_date"
              label="Due date"
              dependencies={['invoice_date']}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_rule, due: Dayjs | null | undefined) => {
                    const invoiceDate = getFieldValue('invoice_date') as Dayjs | undefined
                    return check(
                      !due || !invoiceDate || !due.isBefore(invoiceDate, 'day'),
                      'On or after the invoice date',
                    )
                  },
                }),
              ]}
            >
              <DatePicker />
            </Form.Item>
          </Flex>
          {noTemplates ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="The issuing company has no approved invoice template."
            />
          ) : null}

          <Typography.Text strong>Items</Typography.Text>
          <Form.List name="lines" rules={[{ validator: atLeastOneLine }]}>
            {(fields, { add, remove }, { errors }) => (
              <div style={{ marginTop: 8 }}>
                {fields.length > 0 ? (
                  <Flex gap={8} style={{ marginBottom: 4 }}>
                    <Typography.Text type="secondary" style={{ flex: 1, fontSize: 12 }}>
                      Description
                    </Typography.Text>
                    <Typography.Text type="secondary" style={{ width: 90, fontSize: 12 }}>
                      Qty
                    </Typography.Text>
                    <Typography.Text type="secondary" style={{ width: 130, fontSize: 12 }}>
                      Unit price
                    </Typography.Text>
                    <span style={{ width: 32 }} />
                  </Flex>
                ) : null}
                {fields.map((field, index) => (
                  <Flex key={field.key} gap={8} align="start">
                    <Form.Item
                      name={[field.name, 'description']}
                      rules={[{ required: true, whitespace: true, message: 'Describe the item' }]}
                      style={{ flex: 1 }}
                    >
                      <Input
                        aria-label={`Item ${String(index + 1)} description`}
                        placeholder="Description"
                        maxLength={500}
                      />
                    </Form.Item>
                    <Form.Item
                      name={[field.name, 'quantity']}
                      rules={[{ required: true, message: 'Quantity' }, { validator: aboveZero }]}
                    >
                      <InputNumber
                        aria-label={`Item ${String(index + 1)} quantity`}
                        placeholder="Qty"
                        min={0}
                        step={1}
                        style={{ width: 90 }}
                      />
                    </Form.Item>
                    <Form.Item
                      name={[field.name, 'unit_price']}
                      rules={[{ required: true, message: 'Price' }, { validator: notNegative }]}
                    >
                      <InputNumber
                        aria-label={`Item ${String(index + 1)} unit price`}
                        placeholder="Unit price"
                        prefix="$"
                        min={0}
                        step={0.01}
                        precision={2}
                        style={{ width: 130 }}
                      />
                    </Form.Item>
                    <Button
                      type="text"
                      aria-label={`Remove item ${String(index + 1)}`}
                      icon={<MinusCircleOutlined />}
                      // An invoice always keeps at least one item.
                      disabled={fields.length <= 1}
                      onClick={() => {
                        remove(field.name)
                      }}
                    />
                  </Flex>
                ))}
                <Form.Item>
                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      add({ description: '', quantity: 1, unit_price: null })
                    }}
                  >
                    Add item
                  </Button>
                  <Form.ErrorList errors={errors} />
                </Form.Item>
              </div>
            )}
          </Form.List>
```
- Replace with:
```tsx
            <Form.Item
              name="due_date"
              label="Due date"
              dependencies={['invoice_date']}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_rule, due: Dayjs | null | undefined) => {
                    const invoiceDate = getFieldValue('invoice_date') as Dayjs | undefined
                    return check(
                      !due || !invoiceDate || !due.isBefore(invoiceDate, 'day'),
                      'On or after the invoice date',
                    )
                  },
                }),
              ]}
            >
              <DatePicker />
            </Form.Item>
            <Form.Item name="tip" label="Tip (optional)" rules={[{ validator: notNegative }]}>
              <InputNumber
                aria-label="Tip"
                placeholder="0.00"
                prefix="$"
                min={0}
                step={0.01}
                precision={2}
                style={{ width: 120 }}
              />
            </Form.Item>
          </Flex>
          {noTemplates ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="The issuing company has no approved invoice template."
            />
          ) : null}

          <Typography.Text strong>Items</Typography.Text>
          <Form.List name="lines" rules={[{ validator: atLeastOneLine }]}>
            {(fields, { add, remove }, { errors }) => (
              <div style={{ marginTop: 8 }}>
                {fields.map((field, index) => (
                  <div
                    key={field.key}
                    style={{
                      border: '1px solid #f0f0f0',
                      borderRadius: 6,
                      padding: '10px 10px 0',
                      marginBottom: 10,
                    }}
                  >
                    <Flex gap={8} wrap align="start">
                      <Form.Item
                        name={[field.name, 'service_date']}
                        label="Service date"
                        style={{ width: 140 }}
                      >
                        <DatePicker
                          aria-label={`Item ${String(index + 1)} service date`}
                          placeholder="Date"
                          style={{ width: '100%' }}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'customer_name']}
                        label="Customer"
                        style={{ flex: 1, minWidth: 140 }}
                      >
                        <Input
                          aria-label={`Item ${String(index + 1)} customer`}
                          placeholder="Customer"
                          maxLength={200}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'quantity']}
                        label="Qty / Hours"
                        rules={[{ required: true, message: 'Quantity' }, { validator: aboveZero }]}
                      >
                        <InputNumber
                          aria-label={`Item ${String(index + 1)} quantity`}
                          placeholder="Qty / Hrs"
                          min={0}
                          step={0.5}
                          style={{ width: 96 }}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'unit_price']}
                        label="Rate"
                        rules={[{ required: true, message: 'Price' }, { validator: notNegative }]}
                      >
                        <InputNumber
                          aria-label={`Item ${String(index + 1)} unit price`}
                          placeholder="Unit price"
                          prefix="$"
                          min={0}
                          step={0.01}
                          precision={2}
                          style={{ width: 118 }}
                        />
                      </Form.Item>
                      <Button
                        type="text"
                        aria-label={`Remove item ${String(index + 1)}`}
                        icon={<MinusCircleOutlined />}
                        style={{ marginTop: 30 }}
                        // An invoice always keeps at least one item.
                        disabled={fields.length <= 1}
                        onClick={() => {
                          remove(field.name)
                        }}
                      />
                    </Flex>
                    <Flex gap={8} wrap align="start">
                      <Form.Item
                        name={[field.name, 'service_address']}
                        label="Service address"
                        style={{ flex: 1, minWidth: 180 }}
                      >
                        <Input
                          aria-label={`Item ${String(index + 1)} service address`}
                          placeholder="Service address"
                          maxLength={500}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'description']}
                        label="Description"
                        dependencies={[
                          ['lines', field.name, 'service_date'],
                          ['lines', field.name, 'customer_name'],
                          ['lines', field.name, 'service_address'],
                        ]}
                        rules={[
                          ({ getFieldValue }) => ({
                            validator: (_rule, value: string | undefined) => {
                              const line = getFieldValue(['lines', field.name]) as
                                | InvoiceLineValues
                                | undefined
                              const hasText =
                                (value?.trim() ?? '') !== '' ||
                                line?.service_date != null ||
                                (line?.customer_name?.trim() ?? '') !== '' ||
                                (line?.service_address?.trim() ?? '') !== ''
                              return check(hasText, 'Describe the item')
                            },
                          }),
                        ]}
                        style={{ flex: 1, minWidth: 180 }}
                      >
                        <Input
                          aria-label={`Item ${String(index + 1)} description`}
                          placeholder="Description"
                          maxLength={500}
                        />
                      </Form.Item>
                    </Flex>
                  </div>
                ))}
                <Form.Item>
                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      add({
                        description: '',
                        service_date: null,
                        customer_name: '',
                        service_address: '',
                        quantity: 1,
                        unit_price: null,
                      })
                    }}
                  >
                    Add item
                  </Button>
                  <Form.ErrorList errors={errors} />
                </Form.Item>
              </div>
            )}
          </Form.List>
```

2. Edit `src/features/invoices/pages/InvoiceShow.tsx`:
- Find (lines 111–113):
```tsx
                <Descriptions.Item label="Total">{formatCad(invoice.total)}</Descriptions.Item>
                <Descriptions.Item label="Cleaning jobs">
```
- Replace with:
```tsx
                <Descriptions.Item label="Total manpower hours">
                  {String(Number(invoice.total_hours))}
                </Descriptions.Item>
                {invoice.tip > 0 ? (
                  <Descriptions.Item label="Tip">{formatCad(invoice.tip)}</Descriptions.Item>
                ) : null}
                <Descriptions.Item label="Total">{formatCad(invoice.total)}</Descriptions.Item>
                <Descriptions.Item label="Cleaning jobs">
```

#### Step 17. Update Vitest unit and component tests

1. Edit `src/shared/time-zone/timeZone.test.ts`:
- Find (lines 1–6):
```ts
import {
  DEFAULT_TIME_ZONE,
  deviceTimeZone,
  formatSchedule,
  listTimeZones,
} from '@/shared/time-zone/timeZone'
```
- Replace with:
```ts
import {
  DEFAULT_TIME_ZONE,
  deviceTimeZone,
  formatSchedule,
  listTimeZones,
  scheduleIsoDate,
} from '@/shared/time-zone/timeZone'
```
- Find (lines 30–33):
```ts
  it('reads an offset in the input', () => {
    expect(formatSchedule('2026-12-01T02:00:00-07:00', 'UTC')).toBe('Tue 1 Dec 2026, 9:00 AM')
  })
})
```
- Replace with:
```ts
  it('reads an offset in the input', () => {
    expect(formatSchedule('2026-12-01T02:00:00-07:00', 'UTC')).toBe('Tue 1 Dec 2026, 9:00 AM')
  })
})

describe('scheduleIsoDate', () => {
  it('extracts YYYY-MM-DD in the target time zone', () => {
    expect(scheduleIsoDate('2026-11-10T03:00:00+00:00', 'America/Edmonton')).toBe('2026-11-09')
    expect(scheduleIsoDate('2026-11-10T03:00:00+00:00', 'UTC')).toBe('2026-11-10')
  })
})
```

2. Edit `src/shared/invoice-prefill/invoicePrefill.test.ts`:
- Find (lines 41–56):
```ts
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
```
- Replace with:
```ts
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      serviceDate: undefined,
      customerName: undefined,
      serviceAddress: undefined,
      lines: [
        { description: 'Clean 1', amount: 120 },
        { description: 'Clean 2', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: undefined,
    })
```
- Find (lines 68–104):
```ts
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
- Replace with:
```ts
    expect(buildInvoicePrefillParams({ amount: -1 }).toString()).toBe('')
  })

  it('preserves serviceDate, customerName and serviceAddress for single and multi-line prefills', () => {
    const single = buildInvoicePrefillParams({
      issuerId: ISSUER,
      description: 'Deep clean',
      amount: 150,
      serviceDate: '2026-11-09',
      customerName: 'Wren Whitcombe',
      serviceAddress: '42 Oak Ave, Edmonton, AB',
    })
    expect(parseInvoicePrefill(single)).toMatchObject({
      description: 'Deep clean',
      amount: 150,
      serviceDate: '2026-11-09',
      customerName: 'Wren Whitcombe',
      serviceAddress: '42 Oak Ave, Edmonton, AB',
    })

    const multi = buildInvoicePrefillParams({
      issuerId: ISSUER,
      lines: [
        {
          description: 'Clean 1',
          amount: 120,
          serviceDate: '2026-11-09',
          customerName: 'Wren Whitcombe',
          serviceAddress: '42 Oak Ave',
        },
        { description: 'Clean 2', amount: 180 },
      ],
    })
    expect(parseInvoicePrefill(multi).lines).toEqual([
      {
        description: 'Clean 1',
        amount: 120,
        serviceDate: '2026-11-09',
        customerName: 'Wren Whitcombe',
        serviceAddress: '42 Oak Ave',
      },
      { description: 'Clean 2', amount: 180 },
    ])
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
      serviceDate: undefined,
      customerName: undefined,
      serviceAddress: undefined,
      lines: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: [DRAFT_1],
    })
  })

  it('ignores bad values instead of failing', () => {
    const params = new URLSearchParams(
      'issuer=nope&client=&description=%20%20&amount=abc&serviceDate=bad-date&lines=bad&jobs=nope&replaceDrafts=nope',
    )
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: undefined,
      billToKind: undefined,
      clientId: undefined,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      serviceDate: undefined,
      customerName: undefined,
      serviceAddress: undefined,
      lines: undefined,
      cleaningJobIds: undefined,
      replaceDraftIds: undefined,
    })
  })
```
- Find (lines 145–160):
```ts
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
```
- Replace with:
```ts
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      serviceDate: undefined,
      customerName: undefined,
      serviceAddress: undefined,
      lines: [
        { description: 'Job 1', amount: 120 },
        { description: 'Deep', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: undefined,
    })
```

3. Edit `src/features/cleaning-jobs/utils/invoiceCreateUrl.test.ts`:
- Find (lines 40–50):
```ts
describe('invoiceCreateUrl', () => {
  it('prefills the issuer, client, line description, rate and job id', () => {
    expect(invoiceCreateUrl(job())).toBe(
      `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
        `&description=6+hr+deep+clean%3A+oven&amount=150&jobs=${JOB}`,
    )
  })
```
- Replace with:
```ts
describe('invoiceCreateUrl', () => {
  it('prefills the issuer, client, line description, rate, service date, customer name and job id', () => {
    expect(invoiceCreateUrl(job(), { timeZone: 'UTC' })).toBe(
      `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
        `&description=6+hr+deep+clean%3A+oven&amount=150&serviceDate=2026-12-01&customerName=Xavier+Ashby&jobs=${JOB}`,
    )
  })
```

4. Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`:
- Find (lines 742–746):
```tsx
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
          `&description=6+hr+deep+clean%3A+oven&amount=150&jobs=${JOB_1}`,
      )
```
- Replace with:
```tsx
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
          `&description=6+hr+deep+clean%3A+oven&amount=150&serviceDate=2026-12-01&customerName=Xavier+Ashby` +
          `&serviceAddress=12+Maple+Ridge+Crescent%2C+Edmonton%2C+AB%2C+T5J+0N3%2C+CA&jobs=${JOB_1}`,
      )
```
- Find (lines 788–792):
```tsx
    expect(screen.getByTestId('path')).toHaveTextContent(
      `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
        `&description=6+hr+deep+clean%3A+oven&amount=150&jobs=${JOB_1}&replaceDrafts=${DRAFT_ID}&replaceDraftNumbers=TT-20261201-01`,
    )
```
- Replace with:
```tsx
    expect(screen.getByTestId('path')).toHaveTextContent(
      `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
        `&description=6+hr+deep+clean%3A+oven&amount=150&serviceDate=2026-12-01&customerName=Xavier+Ashby` +
        `&serviceAddress=12+Maple+Ridge+Crescent%2C+Edmonton%2C+AB%2C+T5J+0N3%2C+CA&jobs=${JOB_1}&replaceDrafts=${DRAFT_ID}&replaceDraftNumbers=TT-20261201-01`,
    )
```

5. Edit `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`:
- Find (lines 230–234):
```tsx
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=${COMPANY_ID}&client=${CLIENT_ID}` +
          `&description=Oven+clean&amount=75.5&jobs=${JOB_ID}&replaceDrafts=${DRAFT_ID}&replaceDraftNumbers=TT-20261201-01`,
      )
```
- Replace with:
```tsx
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=${COMPANY_ID}&client=${CLIENT_ID}` +
          `&description=Oven+clean&amount=75.5&serviceDate=2026-12-01&customerName=Xavier+Ashby` +
          `&serviceAddress=12+Maple+Ridge+Crescent%2C+Edmonton%2C+AB&jobs=${JOB_ID}&replaceDrafts=${DRAFT_ID}&replaceDraftNumbers=TT-20261201-01`,
      )
```

6. Edit `src/features/clients/api/fetchDoneJobsForClient.test.ts`:
- Find (lines 8–45):
```ts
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
```
- Replace with:
```ts
      {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
        rate: 140,
        description: '4 hr regular clean',
        client_id: 'c1',
        clients: { name: 'Xavier Ashby' },
        properties: {
          address_line_1: '1 Main St',
          address_line_2: null,
          city: 'Edmonton',
          province_state: 'AB',
          postal_code: 'T5J 0A1',
          country_code: 'CA',
        },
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
        client_name: 'Xavier Ashby',
        address: '1 Main St, Edmonton, AB T5J 0A1, CA',
        description: '4 hr regular clean',
        rate: 140,
        schedule: '2026-12-01T09:00:00+00:00',
        cleaning_types: [{ name: 'Regular' }],
      },
    ])
```

7. Edit `src/features/invoices/api/fetchInvoiceJobOptions.test.ts`:
- Find (lines 12–28):
```ts
        clients: { name: 'Xavier Ashby', company_id: 'co1' },
        cleaning_job_cleaning_types: [{ cleaning_types: { name: 'Regular' } }],
      },
    ]
    const extra = [
      {
        id: 'j2',
        schedule: '2026-12-02T09:00:00+00:00',
        rate: 200,
        description: 'Clean 2',
        client_id: 'c2',
        clients: { name: 'Yara Bexley', company_id: 'co1' },
        cleaning_job_cleaning_types: [],
      },
    ]
```
- Replace with:
```ts
        clients: { name: 'Xavier Ashby', company_id: 'co1' },
        properties: {
          address_line_1: '1 Main St',
          address_line_2: null,
          city: 'Edmonton',
          province_state: 'AB',
          postal_code: 'T5J 0A1',
          country_code: 'CA',
        },
        cleaning_job_cleaning_types: [{ cleaning_types: { name: 'Regular' } }],
      },
    ]
    const extra = [
      {
        id: 'j2',
        schedule: '2026-12-02T09:00:00+00:00',
        rate: 200,
        description: 'Clean 2',
        client_id: 'c2',
        clients: { name: 'Yara Bexley', company_id: 'co1' },
        properties: {
          address_line_1: '22 Pine Rd',
          address_line_2: null,
          city: 'Edmonton',
          province_state: 'AB',
          postal_code: null,
          country_code: null,
        },
        cleaning_job_cleaning_types: [],
      },
    ]
```
- Find (lines 69–75):
```ts
    expect(result.map((row) => row.id)).toEqual(['j2', 'j1'])
    expect(result[0]?.client_name).toBe('Yara Bexley')
    expect(result[0]?.existing_invoice?.invoice_number).toBe('TT-20261202-01')
    expect(result[1]?.cleaning_types).toEqual([{ name: 'Regular' }])
```
- Replace with:
```ts
    expect(result.map((row) => row.id)).toEqual(['j2', 'j1'])
    expect(result[0]?.client_name).toBe('Yara Bexley')
    expect(result[0]?.address).toBe('22 Pine Rd, Edmonton, AB')
    expect(result[0]?.existing_invoice?.invoice_number).toBe('TT-20261202-01')
    expect(result[1]?.cleaning_types).toEqual([{ name: 'Regular' }])
```

8. Edit `src/features/invoices/api/fetchInvoice.test.ts`:
- Find (line 21):
```ts
      '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant, company_billed_to_id), ' +
```
- Replace with:
```ts
      '*, invoice_lines(position, description, service_date, customer_name, service_address, quantity, unit_price), invoice_templates(variant, company_billed_to_id), ' +
```

9. Edit `src/features/invoices/api/saveInvoice.test.ts`:
- Find (lines 14–48):
```ts
  notes: null,
  termsAndConditions: null,
  lines: [{ description: 'Deep clean', quantity: 2, unit_price: 100 }],
}

describe('saveInvoice', () => {
  it('sends every argument, nulls included, and returns the invoice id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'i1', error: null }) }
    await expect(saveInvoice(client as unknown as AppSupabaseClient, input)).resolves.toBe('i1')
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
- Replace with:
```ts
  notes: null,
  termsAndConditions: null,
  tip: 0,
  lines: [
    {
      description: 'Deep clean',
      service_date: null,
      customer_name: null,
      service_address: null,
      quantity: 2,
      unit_price: 100,
    },
  ],
}

describe('saveInvoice', () => {
  it('sends every argument, nulls included, and returns the invoice id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'i1', error: null }) }
    await expect(saveInvoice(client as unknown as AppSupabaseClient, input)).resolves.toBe('i1')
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
      p_lines: [
        {
          description: 'Deep clean',
          service_date: null,
          customer_name: null,
          service_address: null,
          quantity: 2,
          unit_price: 100,
        },
      ],
      p_terms_and_conditions: null,
      p_cleaning_job_ids: null,
      p_replace_draft_invoice_ids: null,
      p_tip: 0,
    })
  })

  it('forwards cleaningJobIds, replaceDraftIds and tip when provided', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'i1', error: null }) }
    await saveInvoice(client as unknown as AppSupabaseClient, {
      ...input,
      tip: 25,
      cleaningJobIds: ['j1', 'j2'],
      replaceDraftIds: ['d1'],
    })
    expect(client.rpc).toHaveBeenCalledWith(
      'save_invoice',
      expect.objectContaining({
        p_cleaning_job_ids: ['j1', 'j2'],
        p_replace_draft_invoice_ids: ['d1'],
        p_tip: 25,
      }),
    )
  })
```

10. Edit `src/features/invoices/utils/invoiceForm.test.ts`:
- Find (lines 20–36):
```ts
  notes: '  Thanks!  ',
  terms_and_conditions: '  Net 14  ',
  lines: [
    { description: ' Deep clean ', quantity: 2, unit_price: 100 },
    { description: '', quantity: 1, unit_price: 5 },
  ],
}

describe('newInvoiceValues', () => {
  it('bills a client, is dated today and has one empty line', () => {
    const values = newInvoiceValues()
    expect(values.bill_to_kind).toBe('client')
    expect(values.invoice_date?.isSame(dayjs(), 'day')).toBe(true)
    expect(values.lines).toEqual([{ description: '', quantity: 1, unit_price: null }])
  })
```
- Replace with:
```ts
  notes: '  Thanks!  ',
  terms_and_conditions: '  Net 14  ',
  tip: 15,
  lines: [
    { description: ' Deep clean ', quantity: 2, unit_price: 100 },
    { description: '', quantity: 1, unit_price: 5 },
  ],
}

describe('newInvoiceValues', () => {
  it('bills a client, is dated today and has one empty line', () => {
    const values = newInvoiceValues()
    expect(values.bill_to_kind).toBe('client')
    expect(values.invoice_date?.isSame(dayjs(), 'day')).toBe(true)
    expect(values.tip).toBeNull()
    expect(values.lines).toEqual([
      {
        description: '',
        service_date: null,
        customer_name: '',
        service_address: '',
        quantity: 1,
        unit_price: null,
      },
    ])
  })
```
- Find (lines 52–120):
```ts
describe('toDraft', () => {
  it('builds the draft from the complete lines, billing only the chosen kind', () => {
    expect(toDraft(filled)).toEqual({
      issued_by_company_id: 'co1',
      client_id: 'c1',
      bill_to_company_id: null,
      variant: 'modern',
      invoice_date: '2026-12-09',
      due_date: '2026-12-23',
      notes: 'Thanks!',
      terms_and_conditions: 'Net 14',
      lines: [{ description: 'Deep clean', quantity: 2, unit_price: 100 }],
    })
  })

  it('carries the number of an invoice being edited', () => {
    expect(toDraft(filled, 'TT-20261209-01')).toMatchObject({ invoice_number: 'TT-20261209-01' })
    expect(toDraft(filled)).not.toHaveProperty('invoice_number')
  })

  it('bills the company when the kind is company', () => {
    expect(toDraft({ ...filled, bill_to_kind: 'company' })).toMatchObject({
      client_id: null,
      bill_to_company_id: 'co2',
    })
  })

  it('is null until the form can be previewed', () => {
    expect(toDraft(undefined)).toBeNull()
    expect(toDraft({ ...filled, issued_by_company_id: undefined })).toBeNull()
    expect(toDraft({ ...filled, client_id: undefined })).toBeNull()
    expect(toDraft({ ...filled, variant: undefined })).toBeNull()
    expect(
      toDraft({ ...filled, lines: [{ description: 'x', quantity: 0, unit_price: 1 }] }),
    ).toBeNull()
    expect(
      toDraft({ ...filled, lines: [{ description: 'x', quantity: 1, unit_price: null }] }),
    ).toBeNull()
  })
})

describe('toSaveInput', () => {
  it('sends every line, the dates as YYYY-MM-DD and the target invoice', () => {
    expect(
      toSaveInput(filled, {
        invoiceId: 'i1',
        expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
        templateId: 't2',
      }),
    ).toEqual({
      invoiceId: 'i1',
      expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
      issuedByCompanyId: 'co1',
      clientId: 'c1',
      billToCompanyId: null,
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
```
- Replace with:
```ts
describe('toDraft', () => {
  it('builds the draft from the complete lines, billing only the chosen kind', () => {
    expect(toDraft(filled)).toEqual({
      issued_by_company_id: 'co1',
      client_id: 'c1',
      bill_to_company_id: null,
      variant: 'modern',
      invoice_date: '2026-12-09',
      due_date: '2026-12-23',
      notes: 'Thanks!',
      terms_and_conditions: 'Net 14',
      tip: 15,
      lines: [
        {
          description: 'Deep clean',
          service_date: null,
          customer_name: null,
          service_address: null,
          quantity: 2,
          unit_price: 100,
        },
      ],
    })
  })

  it('accepts a line with customer, date, or address even when description is blank', () => {
    expect(
      toDraft({
        ...filled,
        tip: null,
        lines: [
          {
            description: '',
            service_date: dayjs('2026-11-09'),
            customer_name: ' Wren Whitcombe ',
            service_address: ' 42 Oak Ave ',
            quantity: 4,
            unit_price: 30,
          },
        ],
      }),
    ).toMatchObject({
      tip: 0,
      lines: [
        {
          description: null,
          service_date: '2026-11-09',
          customer_name: 'Wren Whitcombe',
          service_address: '42 Oak Ave',
          quantity: 4,
          unit_price: 30,
        },
      ],
    })
  })

  it('carries the number of an invoice being edited', () => {
    expect(toDraft(filled, 'TT-20261209-01')).toMatchObject({ invoice_number: 'TT-20261209-01' })
    expect(toDraft(filled)).not.toHaveProperty('invoice_number')
  })

  it('bills the company when the kind is company', () => {
    expect(toDraft({ ...filled, bill_to_kind: 'company' })).toMatchObject({
      client_id: null,
      bill_to_company_id: 'co2',
    })
  })

  it('is null until the form can be previewed', () => {
    expect(toDraft(undefined)).toBeNull()
    expect(toDraft({ ...filled, issued_by_company_id: undefined })).toBeNull()
    expect(toDraft({ ...filled, client_id: undefined })).toBeNull()
    expect(toDraft({ ...filled, variant: undefined })).toBeNull()
    expect(toDraft({ ...filled, tip: -1 })).toBeNull()
    expect(
      toDraft({ ...filled, lines: [{ description: 'x', quantity: 0, unit_price: 1 }] }),
    ).toBeNull()
    expect(
      toDraft({ ...filled, lines: [{ description: 'x', quantity: 1, unit_price: null }] }),
    ).toBeNull()
  })
})

describe('toSaveInput', () => {
  it('sends every line, the dates as YYYY-MM-DD and the target invoice', () => {
    expect(
      toSaveInput(filled, {
        invoiceId: 'i1',
        expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
        templateId: 't2',
      }),
    ).toEqual({
      invoiceId: 'i1',
      expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
      issuedByCompanyId: 'co1',
      clientId: 'c1',
      billToCompanyId: null,
      templateId: 't2',
      invoiceDate: '2026-12-09',
      dueDate: '2026-12-23',
      notes: 'Thanks!',
      termsAndConditions: 'Net 14',
      tip: 15,
      cleaningJobIds: [],
      replaceDraftIds: null,
      lines: [
        {
          description: 'Deep clean',
          service_date: null,
          customer_name: null,
          service_address: null,
          quantity: 2,
          unit_price: 100,
        },
        {
          description: null,
          service_date: null,
          customer_name: null,
          service_address: null,
          quantity: 1,
          unit_price: 5,
        },
      ],
    })
  })
```

11. Edit `src/features/invoices/utils/invoicePrefill.test.ts` and `src/features/invoices/utils/invoiceToFormValues.test.ts`:
- In `src/features/invoices/utils/invoicePrefill.test.ts`, find (lines 9–51):
```ts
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

  it('keeps the new invoice defaults when there is no prefill', () => {
    const values = invoicePrefillValues({})
    expect(values.issued_by_company_id).toBeUndefined()
    expect(values.client_id).toBeUndefined()
    expect(values.terms_and_conditions).toBe(DEFAULT_INVOICE_TERMS)
    expect(values.lines).toEqual([{ description: '', quantity: 1, unit_price: null }])
  })

  it('keeps the empty line when the prefill has only whitespace and no amount', () => {
    expect(invoicePrefillValues({ description: '  ' }).lines).toEqual([
      { description: '', quantity: 1, unit_price: null },
    ])
  })

  it('keeps a zero rate instead of dropping the line', () => {
    expect(invoicePrefillValues({ amount: 0 }).lines).toEqual([
      { description: '', quantity: 1, unit_price: 0 },
    ])
  })
```
- Replace with:
```ts
  it('fills the issuer, the client, cleaning job ids, and lines from the prefill', () => {
    const values = invoicePrefillValues({
      issuerId: ISSUER,
      clientId: CLIENT,
      lines: [
        {
          description: 'Deep clean',
          amount: 150,
          serviceDate: '2026-11-09',
          customerName: 'Wren Whitcombe',
          serviceAddress: '42 Oak Ave',
        },
        { description: 'Oven clean', amount: 50 },
      ],
      cleaningJobIds: ['j1', 'j2'],
    })
    expect(values).toMatchObject({
      issued_by_company_id: ISSUER,
      bill_to_kind: 'client',
      client_id: CLIENT,
      cleaning_job_ids: ['j1', 'j2'],
      tip: null,
      lines: [
        {
          description: 'Deep clean',
          customer_name: 'Wren Whitcombe',
          service_address: '42 Oak Ave',
          quantity: 1,
          unit_price: 150,
        },
        {
          description: 'Oven clean',
          service_date: null,
          customer_name: '',
          service_address: '',
          quantity: 1,
          unit_price: 50,
        },
      ],
    })
    expect(values.lines?.[0]?.service_date?.format('YYYY-MM-DD')).toBe('2026-11-09')
    expect(values.invoice_date).toBeDefined()
  })

  it('keeps the new invoice defaults when there is no prefill', () => {
    const values = invoicePrefillValues({})
    expect(values.issued_by_company_id).toBeUndefined()
    expect(values.client_id).toBeUndefined()
    expect(values.terms_and_conditions).toBe(DEFAULT_INVOICE_TERMS)
    expect(values.lines).toEqual([
      {
        description: '',
        service_date: null,
        customer_name: '',
        service_address: '',
        quantity: 1,
        unit_price: null,
      },
    ])
  })

  it('keeps the empty line when the prefill has only whitespace and no amount', () => {
    expect(invoicePrefillValues({ description: '  ' }).lines).toEqual([
      {
        description: '',
        service_date: null,
        customer_name: '',
        service_address: '',
        quantity: 1,
        unit_price: null,
      },
    ])
  })

  it('keeps a zero rate instead of dropping the line', () => {
    expect(invoicePrefillValues({ amount: 0 }).lines).toEqual([
      {
        description: '',
        service_date: null,
        customer_name: '',
        service_address: '',
        quantity: 1,
        unit_price: 0,
      },
    ])
  })
```
- In `src/features/invoices/utils/invoiceToFormValues.test.ts`, find (lines 15–35):
```ts
  invoice_status_id: DRAFT_STATUS_ID,
  description: null,
  data: {},
  notes: null,
  terms_and_conditions: null,
  void_reason: null,
  gst_percent: 5,
  subtotal: 240,
  gst_amount: 12,
  total: 252,
  paid_on: null,
  payment_method: null,
  payment_reference: null,
  updated_at: '2026-12-09T10:00:00.123456+00:00',
  invoice_lines: [
    { position: 2, description: 'Windows', quantity: 1, unit_price: 40 },
    { position: 1, description: 'Deep clean', quantity: 2, unit_price: 100 },
  ],
```
- Replace with:
```ts
  invoice_status_id: DRAFT_STATUS_ID,
  description: null,
  notes: null,
  terms_and_conditions: null,
  void_reason: null,
  gst_percent: 5,
  subtotal: 240,
  gst_amount: 12,
  tip: 15,
  total: 267,
  total_hours: 3,
  paid_on: null,
  payment_method: null,
  payment_reference: null,
  updated_at: '2026-12-09T10:00:00.123456+00:00',
  invoice_lines: [
    {
      position: 2,
      description: 'Windows',
      service_date: null,
      customer_name: null,
      service_address: null,
      quantity: 1,
      unit_price: 40,
    },
    {
      position: 1,
      description: 'Deep clean',
      service_date: '2026-11-09',
      customer_name: 'Wren Whitcombe',
      service_address: '42 Oak Ave',
      quantity: 2,
      unit_price: 100,
    },
  ],
```
- Find (lines 59–68):
```ts
      notes: '',
      terms_and_conditions: '',
      lines: [
        { description: 'Deep clean', quantity: 2, unit_price: 100 },
        { description: 'Windows', quantity: 1, unit_price: 40 },
      ],
    })
    expect(values.invoice_date?.format('YYYY-MM-DD')).toBe('2026-12-09')
```
- Replace with:
```ts
      notes: '',
      terms_and_conditions: '',
      tip: 15,
      lines: [
        {
          description: 'Deep clean',
          customer_name: 'Wren Whitcombe',
          service_address: '42 Oak Ave',
          quantity: 2,
          unit_price: 100,
        },
        {
          description: 'Windows',
          service_date: null,
          customer_name: '',
          service_address: '',
          quantity: 1,
          unit_price: 40,
        },
      ],
    })
    expect(values.lines?.[0]?.service_date?.format('YYYY-MM-DD')).toBe('2026-11-09')
    expect(values.invoice_date?.format('YYYY-MM-DD')).toBe('2026-12-09')
```

12. Edit `src/features/invoices/components/InvoiceForm.test.tsx`:
- Find (lines 166–176):
```ts
const TIDY_BILLING = {
  company_id: TIDY,
  address_line_1: '100 Sample Avenue NW',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0A1',
  country_code: 'CA',
  gst_percent: 5,
  invoice_email: 'billing@tidyteam.example',
}
```
- Replace with:
```ts
const TIDY_BILLING = {
  company_id: TIDY,
  name: null as string | null,
  address_line_1: '100 Sample Avenue NW',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0A1',
  country_code: 'CA',
  gst_percent: 5,
  invoice_email: 'billing@tidyteam.example',
}
```
- Find (lines 332–345):
```tsx
      expect(useRenderedInvoice).toHaveBeenLastCalledWith({
        draft: {
          issued_by_company_id: TIDY,
          client_id: 'c1',
          bill_to_company_id: null,
          variant: 'classic',
          invoice_date: dayjs().format('YYYY-MM-DD'),
          due_date: null,
          notes: DEFAULT_INVOICE_NOTES,
          terms_and_conditions: DEFAULT_INVOICE_TERMS,
          lines: [{ description: 'Deep clean', quantity: 1, unit_price: 120 }],
        },
      })
```
- Replace with:
```tsx
      expect(useRenderedInvoice).toHaveBeenLastCalledWith({
        draft: {
          issued_by_company_id: TIDY,
          client_id: 'c1',
          bill_to_company_id: null,
          variant: 'classic',
          invoice_date: dayjs().format('YYYY-MM-DD'),
          due_date: null,
          notes: DEFAULT_INVOICE_NOTES,
          terms_and_conditions: DEFAULT_INVOICE_TERMS,
          tip: 0,
          lines: [
            {
              description: 'Deep clean',
              service_date: null,
              customer_name: null,
              service_address: null,
              quantity: 1,
              unit_price: 120,
            },
          ],
        },
      })
```
- Find (lines 393–411):
```tsx
      {
        invoiceId: null,
        expectedUpdatedAt: null,
        issuedByCompanyId: TIDY,
        clientId: 'c1',
        billToCompanyId: null,
        templateId: 't-classic',
        invoiceDate: dayjs().format('YYYY-MM-DD'),
        dueDate: null,
        notes: DEFAULT_INVOICE_NOTES,
        termsAndConditions: DEFAULT_INVOICE_TERMS,
        cleaningJobIds: [],
        replaceDraftIds: null,
        lines: [{ description: 'Deep clean', quantity: 1, unit_price: 120 }],
      },
```
- Replace with:
```tsx
      {
        invoiceId: null,
        expectedUpdatedAt: null,
        issuedByCompanyId: TIDY,
        clientId: 'c1',
        billToCompanyId: null,
        templateId: 't-classic',
        invoiceDate: dayjs().format('YYYY-MM-DD'),
        dueDate: null,
        notes: DEFAULT_INVOICE_NOTES,
        termsAndConditions: DEFAULT_INVOICE_TERMS,
        tip: 0,
        cleaningJobIds: [],
        replaceDraftIds: null,
        lines: [
          {
            description: 'Deep clean',
            service_date: null,
            customer_name: null,
            service_address: null,
            quantity: 1,
            unit_price: 120,
          },
        ],
      },
```
- Find (lines 555–569):
```tsx
    await userEvent.click(screen.getByText('Client'))
    await waitFor(() => {
      expect(screen.getByLabelText('Notes')).toHaveValue(DEFAULT_INVOICE_NOTES)
      expect(screen.getByLabelText('Terms and conditions')).toHaveValue(DEFAULT_INVOICE_TERMS)
    })
  })
})
```
- Replace with:
```tsx
    await userEvent.click(screen.getByText('Client'))
    await waitFor(() => {
      expect(screen.getByLabelText('Notes')).toHaveValue(DEFAULT_INVOICE_NOTES)
      expect(screen.getByLabelText('Terms and conditions')).toHaveValue(DEFAULT_INVOICE_TERMS)
    })
  })

  it('shows the issuer billing name when company_billing_details.name is set', async () => {
    loaded.billing = { ...TIDY_BILLING, name: 'The Tidy Team Cleaning Inc.' }
    renderForm()
    expect(await screen.findByText('The Tidy Team Cleaning Inc.')).toBeInTheDocument()
  })

  it('forwards optional tip and per-line customer, address and hours without description', async () => {
    renderForm()
    await userEvent.click(screen.getByRole('combobox', { name: 'Client' }))
    await userEvent.click(await screen.findByTitle('Ellen Park'))
    await userEvent.type(screen.getByLabelText('Item 1 customer'), 'Wren Whitcombe')
    await userEvent.type(screen.getByLabelText('Item 1 service address'), '42 Oak Ave')
    await userEvent.type(screen.getByLabelText('Item 1 unit price'), '30')
    await userEvent.type(screen.getByLabelText('Tip'), '25')
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          tip: 25,
          lines: [
            expect.objectContaining({
              description: null,
              customer_name: 'Wren Whitcombe',
              service_address: '42 Oak Ave',
              quantity: 1,
              unit_price: 30,
            }),
          ],
        }),
      )
    })
  })
})
```

13. Edit `src/features/invoices/pages/InvoiceShow.test.tsx` and `src/features/invoices/pages/InvoiceEdit.test.tsx`:
- In `src/features/invoices/pages/InvoiceShow.test.tsx`:
  - Find (lines 72–91):
```ts
  invoice_status_id: SENT_STATUS_ID,
  description: null,
  data: {},
  notes: null,
  terms_and_conditions: null,
  void_reason: null,
  gst_percent: 5,
  subtotal: 200,
  gst_amount: 10,
  total: 210,
  paid_on: null,
  payment_method: null,
  payment_reference: null,
  updated_at: '2026-12-01T10:00:00.123456+00:00',
  invoice_lines: [{ position: 1, description: 'Deep clean', quantity: 2, unit_price: 100 }],
```
  - Replace with:
```ts
  invoice_status_id: SENT_STATUS_ID,
  description: null,
  notes: null,
  terms_and_conditions: null,
  void_reason: null,
  gst_percent: 5,
  subtotal: 200,
  gst_amount: 10,
  tip: 0,
  total: 210,
  total_hours: 2,
  paid_on: null,
  payment_method: null,
  payment_reference: null,
  updated_at: '2026-12-01T10:00:00.123456+00:00',
  invoice_lines: [
    {
      position: 1,
      description: 'Deep clean',
      service_date: null,
      customer_name: null,
      service_address: null,
      quantity: 2,
      unit_price: 100,
    },
  ],
```
  - Find (lines 269–275):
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
  it('shows Total manpower hours and Tip when tip > 0', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, tip: 25, total: 235, total_hours: 6 },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Total manpower hours')).toBeInTheDocument()
    expect(screen.getByText('6')).toBeInTheDocument()
    expect(screen.getByText('Tip')).toBeInTheDocument()
    expect(screen.getByText('$25.00')).toBeInTheDocument()
  })

  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/show/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })
})
```
- In `src/features/invoices/pages/InvoiceEdit.test.tsx`, find (lines 48–66):
```ts
  invoice_status_id: DRAFT_STATUS_ID,
  description: null,
  data: {},
  notes: 'Gate code 1234',
  terms_and_conditions: 'Net 14',
  void_reason: null,
  gst_percent: 5,
  subtotal: 200,
  gst_amount: 10,
  total: 210,
  paid_on: null,
  payment_method: null,
  payment_reference: null,
  updated_at: '2026-12-09T10:00:00.123456+00:00',
  invoice_lines: [{ position: 1, description: 'Deep clean', quantity: 2, unit_price: 100 }],
```
  - Replace with:
```ts
  invoice_status_id: DRAFT_STATUS_ID,
  description: null,
  notes: 'Gate code 1234',
  terms_and_conditions: 'Net 14',
  void_reason: null,
  gst_percent: 5,
  subtotal: 200,
  gst_amount: 10,
  tip: 0,
  total: 210,
  total_hours: 2,
  paid_on: null,
  payment_method: null,
  payment_reference: null,
  updated_at: '2026-12-09T10:00:00.123456+00:00',
  invoice_lines: [
    {
      position: 1,
      description: 'Deep clean',
      service_date: null,
      customer_name: null,
      service_address: null,
      quantity: 2,
      unit_price: 100,
    },
  ],
```

14. Edit Companies tests for `company_billing_details.name`:
- `src/features/companies/utils/billingForm.test.ts`:
  - Find (lines 4–24):
```ts
const EMPTY = {
  invoice_email: null,
  address_line_1: null,
  address_line_2: null,
  city: null,
  province_state: null,
  postal_code: null,
  country_code: null,
  gst_percent: null,
}

describe('toBillingInput', () => {
  it('trims text and turns a blank field into null', () => {
    expect(
      toBillingInput({
        invoice_email: '  accounts@tidyteam.example  ',
        city: '   ',
        address_line_2: '',
      }),
    ).toEqual({ ...EMPTY, invoice_email: 'accounts@tidyteam.example' })
  })
```
  - Replace with:
```ts
const EMPTY = {
  name: null,
  invoice_email: null,
  address_line_1: null,
  address_line_2: null,
  city: null,
  province_state: null,
  postal_code: null,
  country_code: null,
  gst_percent: null,
}

describe('toBillingInput', () => {
  it('trims text and turns a blank field into null', () => {
    expect(
      toBillingInput({
        name: '  The Tidy Team Cleaning Inc.  ',
        invoice_email: '  accounts@tidyteam.example  ',
        city: '   ',
        address_line_2: '',
      }),
    ).toEqual({
      ...EMPTY,
      name: 'The Tidy Team Cleaning Inc.',
      invoice_email: 'accounts@tidyteam.example',
    })
  })
```
- `src/features/companies/api/saveCompany.test.ts`:
  - Find (lines 18–28):
```ts
const BILLING = {
  invoice_email: 'accounts@tidyteam.example',
  gst_percent: 10,
  address_line_1: '100 Sample Avenue NW',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0A1',
  country_code: 'CA',
}
```
  - Replace with:
```ts
const BILLING = {
  name: null as string | null,
  invoice_email: 'accounts@tidyteam.example',
  gst_percent: 10,
  address_line_1: '100 Sample Avenue NW',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0A1',
  country_code: 'CA',
}
```
  - Find (lines 62–72):
```ts
  it('leaves out empty optional values and null lists, so the database default applies', async () => {
    const { client, rpc } = fakeClient({ data: 'new-id', error: null })
    await saveCompany(client, { ...EDIT, companyId: null, subcontractorIds: null })
    const args: Record<string, unknown> = rpc.mock.calls[0]?.[1] ?? {}
    expect(args.p_company_id).toBeUndefined()
    expect(args.p_works_for_company_ids).toBeUndefined()
    expect(args.p_subcontractor_ids).toBeUndefined()
    expect(args.p_address_line_2).toBeUndefined()
    expect(args.p_messenger_link).toBeUndefined()
    expect(args.p_whatsapp).toBeUndefined()
  })
```
  - Replace with:
```ts
  it('leaves out empty optional values and null lists, so the database default applies', async () => {
    const { client, rpc } = fakeClient({ data: 'new-id', error: null })
    await saveCompany(client, { ...EDIT, companyId: null, subcontractorIds: null })
    const args: Record<string, unknown> = rpc.mock.calls[0]?.[1] ?? {}
    expect(args.p_company_id).toBeUndefined()
    expect(args.p_works_for_company_ids).toBeUndefined()
    expect(args.p_subcontractor_ids).toBeUndefined()
    expect(args.p_billing_name).toBeUndefined()
    expect(args.p_address_line_2).toBeUndefined()
    expect(args.p_messenger_link).toBeUndefined()
    expect(args.p_whatsapp).toBeUndefined()
  })

  it('sends p_billing_name when billing.name is set', async () => {
    const { client, rpc } = fakeClient({ data: 'c1', error: null })
    await saveCompany(client, { ...EDIT, billing: { ...BILLING, name: 'Legal Co Inc.' } })
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_billing_name: 'Legal Co Inc.' })
  })
```
- `src/features/companies/pages/CompanyList.test.tsx`:
  - Find (lines 157–168):
```ts
  company_billing_details: {
    company_id: 'b',
    invoice_email: 'accounts@billed.example',
    gst_percent: 7.5,
    address_line_1: '100 Sample Avenue NW',
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0A1',
    country_code: 'CA',
  },
```
  - Replace with:
```ts
  company_billing_details: {
    company_id: 'b',
    name: null,
    invoice_email: 'accounts@billed.example',
    gst_percent: 7.5,
    address_line_1: '100 Sample Avenue NW',
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0A1',
    country_code: 'CA',
  },
```
- `src/features/companies/pages/CompanyEdit.test.tsx`:
  - Find (lines 39–49):
```ts
  company_billing_details: {
    invoice_email: 'accounts@edited.example',
    gst_percent: 10,
    address_line_1: '1 Road',
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0A1',
    country_code: 'CA',
  },
```
  - Replace with:
```ts
  company_billing_details: {
    name: null,
    invoice_email: 'accounts@edited.example',
    gst_percent: 10,
    address_line_1: '1 Road',
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0A1',
    country_code: 'CA',
  },
```

#### Step 18. Update `e2e/invoices.spec.ts`

Edit `e2e/invoices.spec.ts` to verify the updated Maids in Pink columns, `Total Manpower Hours`, `Assigned on save` on draft preview, `Please reference invoice TT-` on saved invoice, and optional `Tip`:
- Find (lines 39–82):
```ts
  const preview = page.frameLocator('iframe[title="Invoice preview"]')
  await expect(preview.locator('body')).toContainText('Sam Newbie')
  await expect(preview.locator('body')).toContainText('Item Description')
  await expect(preview.locator('body')).toContainText('Business No.: 750172363')
  await expect(preview.locator('body')).not.toContainText('Payment Terms')
  await expect(preview.locator('body')).not.toContainText('TOTAL DUE')

  // 2. Switching to Maids in Pink selects its company_billed_to_id template and clears default notes/terms.
  await page.getByText('Company', { exact: true }).click()
  await pickBilledCompany(page, 'Maids in Pink')
  await expect(page.getByLabel('Notes')).toHaveValue('')
  await expect(page.getByLabel('Terms and conditions')).toHaveValue('')

  await expect(preview.locator('body')).toContainText('Maids in Pink')
  await expect(preview.locator('body')).toContainText('Payment Terms')
  await expect(preview.locator('body')).toContainText('Thank you for your business!')
  await expect(preview.locator('body')).toContainText('regular-cleaning partner rate of $30.00')
  await expect(preview.locator('body')).toContainText('TOTAL DUE')

  // 3. Switching back to Client restores the default client template and default notes/terms.
  await page.getByText('Client', { exact: true }).click()
  await expect(page.getByLabel('Notes')).toHaveValue(/Business No\.: 750172363/)
  await expect(preview.locator('body')).toContainText('Sam Newbie')
  await expect(preview.locator('body')).toContainText('Business No.: 750172363')
  await expect(preview.locator('body')).not.toContainText('TOTAL DUE')

  // 4. Switch back to Maids in Pink, save as draft, verify InvoiceShow renders the saved template, then void.
  await page.getByText('Company', { exact: true }).click()
  await expect(preview.locator('body')).toContainText('TOTAL DUE')
  await page.getByRole('button', { name: 'Save as draft' }).click()
  await expect(page).toHaveURL(/\/invoices(\?|$)/)

  const draftRow = page.getByRole('row', { name: /Maids in Pink.*Draft/ }).first()
  await draftRow.getByRole('button', { name: 'View' }).click()
  await expect(page).toHaveURL(/\/invoices\/show\//)

  await expect(page.getByText('Template default')).toHaveCount(2)
  const savedFrame = page.frameLocator('iframe[title="Invoice"]')
  await expect(savedFrame.locator('body')).toContainText(description)
  await expect(savedFrame.locator('body')).toContainText('Payment Terms')
  await expect(savedFrame.locator('body')).toContainText('Please reference invoice TT-')
  await expect(savedFrame.locator('body')).toContainText('Thank you for your business!')
```
- Replace with:
```ts
  const preview = page.frameLocator('iframe[title="Invoice preview"]')
  await expect(preview.getByText('The Tidy Team', { exact: true })).toBeVisible()
  await expect(preview.locator('body')).toContainText('Dally Summers')
  await expect(preview.locator('body')).toContainText('Sam Newbie')
  await expect(preview.locator('body')).toContainText('Item Description')
  await expect(preview.locator('body')).toContainText('Business No.: 750172363')
  await expect(preview.locator('body')).not.toContainText('Payment Terms')
  await expect(preview.locator('body')).not.toContainText('TOTAL DUE')

  // 2. Switching to Maids in Pink selects its company_billed_to_id template and clears default notes/terms.
  await page.getByText('Company', { exact: true }).click()
  await pickBilledCompany(page, 'Maids in Pink')
  await expect(page.getByLabel('Notes')).toHaveValue('')
  await expect(page.getByLabel('Terms and conditions')).toHaveValue('')

  await expect(preview.locator('body')).toContainText('The Tidy Team')
  await expect(preview.locator('body')).not.toContainText('Dally Summers')
  await expect(preview.locator('body')).toContainText('Maids in Pink')
  await expect(preview.locator('body')).toContainText('Date / Customer')
  await expect(preview.locator('body')).toContainText('Service Address')
  await expect(preview.locator('body')).toContainText('Hours')
  await expect(preview.locator('body')).not.toContainText('Qty')
  await expect(preview.locator('body')).toContainText('Total Manpower Hours')
  await expect(preview.locator('body')).toContainText('Payment Terms')
  await expect(preview.locator('body')).toContainText('Please reference invoice Assigned on save with payment.')
  await expect(preview.locator('body')).toContainText('Thank you for your business!')
  await expect(preview.locator('body')).toContainText('regular-cleaning partner rate of $30.00')
  await expect(preview.locator('body')).toContainText('TOTAL DUE')

  // 3. Switching back to Client restores the default client template and default notes/terms.
  await page.getByText('Client', { exact: true }).click()
  await expect(page.getByLabel('Notes')).toHaveValue(/Business No\.: 750172363/)
  await expect(preview.locator('body')).toContainText('Sam Newbie')
  await expect(preview.locator('body')).toContainText('Business No.: 750172363')
  await expect(preview.locator('body')).not.toContainText('TOTAL DUE')

  // 4. Switch back to Maids in Pink, add customer, service address, hours and optional tip, save as draft, verify InvoiceShow, then void.
  await page.getByText('Company', { exact: true }).click()
  await page.getByLabel('Item 1 customer').fill('Wren Whitcombe')
  await page.getByLabel('Item 1 service address').fill('42 Oak Ave, Edmonton, AB')
  await page.getByLabel('Item 1 quantity').fill('5')
  await page.getByLabel('Tip').fill('20')
  await expect(preview.locator('body')).toContainText('Wren Whitcombe')
  await expect(preview.locator('body')).toContainText('42 Oak Ave, Edmonton, AB')
  await expect(preview.locator('body')).toContainText('Total Manpower Hours')
  await expect(preview.locator('body')).toContainText('Tip')
  await expect(preview.locator('body')).toContainText('$20.00')
  await expect(preview.locator('body')).toContainText('TOTAL DUE')
  await page.getByRole('button', { name: 'Save as draft' }).click()
  await expect(page).toHaveURL(/\/invoices(\?|$)/)

  const draftRow = page.getByRole('row', { name: /Maids in Pink.*Draft/ }).first()
  await draftRow.getByRole('button', { name: 'View' }).click()
  await expect(page).toHaveURL(/\/invoices\/show\//)

  await expect(page.getByText('Template default')).toHaveCount(2)
  const savedFrame = page.frameLocator('iframe[title="Invoice"]')
  await expect(savedFrame.locator('body')).toContainText('Wren Whitcombe')
  await expect(savedFrame.locator('body')).toContainText('42 Oak Ave, Edmonton, AB')
  await expect(savedFrame.locator('body')).toContainText('Date / Customer')
  await expect(savedFrame.locator('body')).toContainText('Total Manpower Hours')
  await expect(savedFrame.locator('body')).toContainText('Payment Terms')
  await expect(savedFrame.locator('body')).toContainText('Please reference invoice TT-')
  await expect(savedFrame.locator('body')).toContainText('Thank you for your business!')
```

#### Step 19. Update architecture docs (`0006-Local-Seed-Data.md`, `0018-Invoice-Templates.md`, `0020-Company-Billing-Details.md`, `0022-Invoices.md`) and `AGENTS.md`

1. Edit `docs/architecture/0018-Invoice-Templates.md` (also update the ticket/date metadata to include this work and updated 2026-12-22, and note in Consequences that locally `24_invoice_template_styles.sql` runs before `23_invoices.sql` so the seeded invoice billed to Maids in Pink uses its billed-to template):
- Find (lines 31–59):
```markdown
| Placeholder                                                          | Meaning                                                                                                               |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `{{company_name}}`                                                   | the issuing company's name (`companies.name`)                                                                         |
| `{{company_address}}`                                                | its billing address on one line (`company_billing_details`)                                                           |
| `{{invoice_number}}`                                                 | for example `TT-20261201-01`: company prefix, date, then an incrementing number; empty for a draft                    |
| `{{invoice_title}}`                                                  | the invoice number, or `Invoice #` for a draft with no number yet: use it in the page `<title>`                       |
| `{{date_today}}`                                                     | the invoice date                                                                                                      |
| `{{due_date}}`                                                       | the due date, empty when there is none                                                                                |
| `{{client_full_name}}`                                               | who is billed: the client's name or the company's name                                                                |
| `{{bill_to_address}}`                                                | older name of `billing_address`                                                                                       |
| `{{subtotal}}`, `{{gst_percent}}`, `{{gst_amount}}`, `{{total_due}}` | the amounts the database computed (`price_invoice_lines`); `gst_percent` is for example `5`                           |
| `{{invoice_email}}`                                                  | `company_billing_details.invoice_email`, where payment is sent                                                        |
| `{{company_contact_no}}`                                             | the issuing company's contact number (`companies.contact_no`), empty when not set                                     |
| `{{billing_name}}`                                                   | the billed party's name (same as `client_full_name`): the client's or the company's                                   |
| `{{billing_address}}`                                                | the billed party's address on one line (same as `bill_to_address`); see below                                         |
| `{{billing_email}}`                                                  | a billed company's invoice email (`company_billing_details.invoice_email`); empty for a client                        |
| `{{billing_contact_no}}`                                             | the billed contact number; see below, empty when none                                                                 |
| `{{assets_url}}`                                                     | the location of the company's asset folder, for example `{{assets_url}}/logo.png`                                     |
| `{{#has_logo}} … {{/has_logo}}`                                      | shown only when `invoice-assets/<company id>/logo.png` exists in Storage (`{{^has_logo}}` otherwise)                  |
| `{{#lines}} … {{/lines}}`                                            | repeats for each invoice line, with `{{position}}`, `{{description}}`, `{{quantity}}`, `{{unit_price}}`, `{{amount}}` |
| `{{#notes}} … {{/notes}}`                                            | shown only when the invoice has notes; `{{notes}}` is the text                                                        |
| `{{#terms_and_conditions}} … {{/terms_and_conditions}}`              | shown when the invoice has terms; `{{terms_and_conditions}}` is the text                                              |
| `{{#voided}} … {{/voided}}`                                          | shown only when the invoice is void                                                                                   |
```
- Replace with:
```markdown
| Placeholder                                                                             | Meaning                                                                                                                                                                            |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{{company_name}}`                                                                      | the issuing company's name (`companies.name`)                                                                                                                                      |
| `{{company_billing_name}}`                                           | `company_billing_details.name` (shown below the bold `{{company_name}}` in the From details of general Tidy Team templates; empty when unset, so it is hidden; partner templates like Maids in Pink use `{{company_name}}` only) |
| `{{company_address}}`                                                                   | its billing address on one line (`company_billing_details`)                                                                                                                        |
| `{{invoice_number}}`                                                                    | for example `TT-20261201-01`: company prefix, date, then an incrementing number; empty for a draft                                                                                 |
| `{{invoice_number_or_pending}}`                                                         | the invoice number, or `Assigned on save` for a draft with no number yet                                                                                                           |
| `{{invoice_title}}`                                                                     | the invoice number, or `Invoice #` for a draft with no number yet: use it in the page `<title>`                                                                                    |
| `{{date_today}}`                                                                        | the invoice date                                                                                                                                                                   |
| `{{due_date}}`                                                                          | the due date, empty when there is none                                                                                                                                             |
| `{{client_full_name}}`                                                                  | who is billed: the client's name or the company's name                                                                                                                             |
| `{{bill_to_address}}`                                                                   | older name of `billing_address`                                                                                                                                                    |
| `{{subtotal}}`, `{{gst_percent}}`, `{{gst_amount}}`, `{{total_due}}`                    | the amounts the database computed (`price_invoice_lines`); `gst_percent` is for example `5`                                                                                        |
| `{{#tip}} … {{/tip}}`, `{{tip}}`                                                        | optional non-taxable tip (`invoices.tip`, hidden when `<= 0`)                                                                                                                      |
| `{{total_hours}}`                                                                       | total manpower hours (`invoices.total_hours`, sum of line `quantity`)                                                                                                              |
| `{{invoice_email}}`                                                                     | `company_billing_details.invoice_email`, where payment is sent                                                                                                                     |
| `{{company_contact_no}}`                                                                | the issuing company's contact number (`companies.contact_no`), empty when not set                                                                                                  |
| `{{billing_name}}`                                                                      | the billed party's name (same as `client_full_name`): the client's or the company's                                                                                                |
| `{{billing_address}}`                                                                   | the billed party's address on one line (same as `bill_to_address`); see below                                                                                                      |
| `{{billing_email}}`                                                                     | a billed company's invoice email (`company_billing_details.invoice_email`); empty for a client                                                                                     |
| `{{billing_contact_no}}`                                                                | the billed contact number; see below, empty when none                                                                                                                              |
| `{{assets_url}}`                                                                        | the location of the company's asset folder, for example `{{assets_url}}/logo.png`                                                                                                  |
| `{{#has_logo}} … {{/has_logo}}`                                                         | shown only when `invoice-assets/<company id>/logo.png` exists in Storage (`{{^has_logo}}` otherwise)                                                                               |
| `{{#lines}} … {{/lines}}`                                                               | repeats for each line (`{{position}}`, `{{description}}`, `{{service_date}}`, `{{customer_name}}`, `{{service_address}}`, `{{quantity}}`, `{{hours}}`, `{{unit_price}}`, `{{amount}}`) |
| `{{#notes}} … {{/notes}}`                                                               | shown only when the invoice has notes; `{{notes}}` is the text                                                                                                                     |
| `{{#terms_and_conditions}} … {{/terms_and_conditions}}`                                 | shown when the invoice has terms; `{{terms_and_conditions}}` is the text                                                                                                           |
| `{{#voided}} … {{/voided}}`                                                             | shown only when the invoice is void                                                                                                                                                |
```
- Find (line 60):
```markdown
The Tidy Team pages also print a Terms and Conditions block (`{{#terms_and_conditions}}`, class `terms_and_conditions`). An invoice's own terms replace the default sentence "Please make the payment by the due date.", which the form prefills on a new invoice (`DEFAULT_INVOICE_TERMS`). The block is hidden on a void invoice. It does not print the issuer's invoice email; that email still appears in the issuer details block, through `{{invoice_email}}`.
```
- Replace with:
```markdown
The Tidy Team pages also print a Terms and Conditions block (`{{#terms_and_conditions}}`, class `terms_and_conditions`). An invoice's own terms replace the default sentence "Please make the payment by the due date.", which the form prefills on a new invoice (`DEFAULT_INVOICE_TERMS`). The Maids in Pink partner template keeps the form's default terms blank and falls back to `"Payment is due upon receipt. Please reference invoice {{invoice_number_or_pending}} with payment."` (`Assigned on save` on unsaved drafts). The block is hidden on a void invoice. It does not print the issuer's invoice email; that email still appears in the issuer details block, through `{{invoice_email}}`.

On the four general Tidy Team templates the issuer block shows `{{company_name}}` bold (class `sender`) and, below it in regular text as one of the From details, the optional `{{company_billing_name}}` (wrapped in `{{#company_billing_name}}`, so it is hidden when unset). The Maids in Pink billed-to template uses `{{company_name}}` only.
```

2. Edit `docs/architecture/0020-Company-Billing-Details.md`:
- Find (lines 11–18):
```markdown
| Table and column                                                                                  | Meaning                                                  | Required |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------- |
| `company_billing_details.invoice_email`                                                           | where payment is sent                                    | yes      |
```
- Replace with:
```markdown
| Table and column                                                                                  | Meaning                                                                                     | Required |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------- |
| `company_billing_details.name`                                                                    | optional legal/billing name (e.g. `Dally Summers`, shown below the company name via `{{company_billing_name}}`) | no       |
| `company_billing_details.invoice_email`                                                           | where payment is sent                                                                       | yes      |
```

3. Edit `docs/architecture/0022-Invoices.md`:
- Find (line 11):
```markdown
An invoice is issued **by a company** (`issued_by_company_id`, The Tidy Team by default in the app) and billed to **a client or a company** (exactly one of `client_id` and `bill_to_company_id`, check constraint `invoices_bill_to_one`). An invoice can cover zero, one or many cleaning jobs via the `invoice_cleaning_jobs` join table (`invoices.cleaning_job_id` was removed in migration `0079`). What it charges for is its **lines** in `invoice_lines` (description, quantity, unit price). Its totals (`subtotal`, `gst_percent`, `gst_amount`, `total`) are computed **in the database** by `price_invoice_lines` from the lines and the issuing company's GST rate ([0020](0020-Company-Billing-Details.md)), and stored on the invoice when it is saved, so a later change of rate does not change an issued invoice. The browser never sends a total. An invoice also carries optional `notes` and `terms_and_conditions` text, printed by the template ([0018](0018-Invoice-Templates.md)); the form starts a new invoice with the Tidy Team's default note and terms (`DEFAULT_INVOICE_NOTES`, `DEFAULT_INVOICE_TERMS`), editable before saving, and the template prints the same defaults when an invoice has none. The View page shows both the stored notes and terms, with those defaults when an invoice has neither.
```
- Replace with:
```markdown
An invoice is issued **by a company** (`issued_by_company_id`, The Tidy Team by default in the app) and billed to **a client or a company** (exactly one of `client_id` and `bill_to_company_id`, check constraint `invoices_bill_to_one`). An invoice can cover zero, one or many cleaning jobs via the `invoice_cleaning_jobs` join table (`invoices.cleaning_job_id` was removed in migration `0079`). What it charges for is its **lines** in `invoice_lines` (`description` and/or `service_date`, `customer_name`, `service_address`, plus `quantity`/hours and `unit_price`). Its totals (`subtotal`, `gst_percent`, `gst_amount`, optional non-taxable `tip`, `total`, and `total_hours`) are computed **in the database** by `price_invoice_lines` from the lines, optional tip, and the issuing company's GST rate ([0020](0020-Company-Billing-Details.md)), and stored on the invoice when it is saved, so a later change of rate does not change an issued invoice. The browser never sends a total. An invoice also carries optional `notes` and `terms_and_conditions` text, printed by the template ([0018](0018-Invoice-Templates.md)); the form starts a new invoice with the Tidy Team's default note and terms (`DEFAULT_INVOICE_NOTES`, `DEFAULT_INVOICE_TERMS`), editable before saving, and the template prints the same defaults when an invoice has none. The View page shows both the stored notes and terms, with those defaults when an invoice has neither.
```
- Find (line 43):
```markdown
- `invoices.data` (the old JSON answers) is no longer used by new code.
```
- Replace with:
```markdown
- `invoices.data` (the old JSON answers) was dropped in migration `0089`.
```

4. Edit `docs/architecture/0006-Local-Seed-Data.md`: item 9 records The Tidy Team's seeded billing name as `Dally Summers`; items 10–11 run `24_invoice_template_styles.sql` before `23_invoices.sql` and note the seeded Sent invoice billed to Maids in Pink uses its billed-to template.
5. Edit `AGENTS.md`: the seed layout list puts `24_invoice_template_styles` before `23_invoices`.
6. Edit `docs/architecture/0020-Company-Billing-Details.md`: its table row for `company_billing_details.name` now gives `Dally Summers` as the example and says it is shown below the company name via `{{company_billing_name}}`; metadata date is updated 2026-12-22.

#### Step 20. Final verification gate

```bash
pnpm format:check
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm test:all
```

**Expect:**
- `pnpm format:check` exits 0 (run `npx prettier --write <changed files>` if any touched file needs formatting; never reformat untouched files).
- `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run` exits 0 (all unit tests pass without `.env.local`).
- `pnpm test:all` (lint, typecheck, vitest, pgTAP, Deno fn tests, Playwright e2e) exits 0 with all tests passing.

## Rollback

- Before applying migrations `0089` and `0090` to any persistent database, take a `pg_dump`.
- Locally, revert the branch or delete `0089_invoice_line_details_and_tip.sql` and `0090_company_billing_details_name.sql` and run `pnpm db:reset`.
- In a deployed environment where `0089` and `0090` have run, restore from backup or apply a down-migration dropping `name` on `company_billing_details` (restoring the `0071`/`0083` signatures of `save_company_billing_details` and `save_company`), dropping `tip` and `total_hours` on `invoices`, restoring `data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object')`, dropping `service_date`, `customer_name`, and `service_address` on `invoice_lines`, and restoring the `0078`/`0079` signatures of `price_invoice_lines` and `save_invoice`.

## Conventional commits

- **Branch:** `feat/T3C-B101-B102-S103-B104-S105-S106-F107-F108-F109-maids-in-pink-invoice-template`
- **PR title:** `feat(invoices): add base invoice fields, billing name, and MIP template`
- **Commit order:**
  1. `feat(db): add invoice fields, drop data, and add billing name`
     - Stage: `supabase/migrations/0089_invoice_line_details_and_tip.sql`, `supabase/migrations/0090_company_billing_details_name.sql`, `supabase/seeds/22_company_billing_details.sql`, `supabase/seeds/23_invoices.sql`, `src/types/database.types.ts`
     - Footer: `Refs: T3C-B101, T3C-B102, T3C-S103` + `Co-Authored-By`
  2. `test(db): verify invoice fields, dropped data, and billing name`
     - Stage: `supabase/tests/database/invoices.test.sql`, `supabase/tests/database/invoices_seed.test.sql`, `supabase/tests/database/company_billing_details.test.sql`, `supabase/tests/database/company_billing_details_seed.test.sql`, `supabase/tests/database/save_company.test.sql`
     - Footer: `Refs: T3C-B101, T3C-B102, T3C-S103` + `Co-Authored-By`
  3. `feat(functions): render MIP columns, tip, hours, and billing name`
     - Stage: `supabase/functions/render-invoice/view.ts`, `supabase/functions/render-invoice/index.ts`, `supabase/seeds/invoice_templates/tidy-team-to-maids-in-pink.html`, `supabase/seeds/invoice_templates/tidy-team-classic.html`, `supabase/seeds/invoice_templates/tidy-team-modern.html`, `supabase/seeds/invoice_templates/tidy-team-two-tone.html`, `supabase/seeds/invoice_templates/tidy-team-bold-header.html`, `supabase/seeds/24_invoice_template_styles.sql`
     - Footer: `Refs: T3C-B104, T3C-S105, T3C-S106` + `Co-Authored-By`
  4. `test(functions): test MIP template, tip, hours, and billing name`
     - Stage: `supabase/functions/render-invoice/view.test.ts`, `supabase/functions/render-invoice/index.test.ts`, `supabase/functions/render-invoice/templates.test.ts`, `supabase/tests/database/invoice_templates_seed.test.sql`
     - Footer: `Refs: T3C-B104, T3C-S105, T3C-S106` + `Co-Authored-By`
  5. `feat(web): support invoice tip, line details, and billing name`
     - Stage: `src/shared/time-zone/timeZone.ts`, `src/shared/invoice-prefill/invoicePrefill.ts`, `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`, `src/features/clients/api/fetchDoneJobsForClient.ts`, `src/features/clients/pages/ClientList.tsx`, `src/features/companies/utils/billingForm.ts`, `src/features/companies/components/BillingDetailsFields.tsx`, `src/features/companies/api/saveCompany.ts`, `src/features/invoices/api/fetchInvoiceJobOptions.ts`, `src/features/invoices/api/renderInvoice.ts`, `src/features/invoices/api/saveInvoice.ts`, `src/features/invoices/api/fetchInvoice.ts`, `src/features/invoices/utils/invoiceForm.ts`, `src/features/invoices/utils/invoicePrefill.ts`, `src/features/invoices/utils/invoiceToFormValues.ts`, `src/features/invoices/components/InvoiceForm.tsx`, `src/features/invoices/pages/InvoiceShow.tsx`
     - Footer: `Refs: T3C-F107, T3C-F108, T3C-F109` + `Co-Authored-By`
  6. `test(web): update unit tests for invoice fields and billing name`
     - Stage: `src/shared/time-zone/timeZone.test.ts`, `src/shared/invoice-prefill/invoicePrefill.test.ts`, `src/features/cleaning-jobs/utils/invoiceCreateUrl.test.ts`, `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`, `src/features/clients/api/fetchDoneJobsForClient.test.ts`, `src/features/companies/utils/billingForm.test.ts`, `src/features/companies/api/saveCompany.test.ts`, `src/features/companies/pages/CompanyList.test.tsx`, `src/features/companies/pages/CompanyEdit.test.tsx`, `src/features/invoices/api/fetchInvoiceJobOptions.test.ts`, `src/features/invoices/api/fetchInvoice.test.ts`, `src/features/invoices/api/saveInvoice.test.ts`, `src/features/invoices/utils/invoiceForm.test.ts`, `src/features/invoices/utils/invoicePrefill.test.ts`, `src/features/invoices/utils/invoiceToFormValues.test.ts`, `src/features/invoices/components/InvoiceForm.test.tsx`, `src/features/invoices/pages/InvoiceShow.test.tsx`, `src/features/invoices/pages/InvoiceEdit.test.tsx`
     - Footer: `Refs: T3C-F107, T3C-F108, T3C-F109` + `Co-Authored-By`
  7. `test(e2e): verify Maids in Pink template, billing name, and tip`
     - Stage: `e2e/invoices.spec.ts`
     - Footer: `Refs: T3C-F109` + `Co-Authored-By`
  8. `docs(plans): document base invoice fields and billing name`
     - Stage: `docs/architecture/0018-Invoice-Templates.md`, `docs/architecture/0020-Company-Billing-Details.md`, `docs/architecture/0022-Invoices.md`, `.claude/plans/T3C-B101-B102-S103-B104-S105-S106-F107-F108-F109-Maids-In-Pink-Invoice-Template.md`
     - Footer: `Refs: T3C-B101, T3C-B102, T3C-S103, T3C-B104, T3C-S105, T3C-S106, T3C-F107, T3C-F108, T3C-F109` + `Co-Authored-By`
  9. `fix(functions): show company name above billing name`
     - Stage: `docs/architecture/0018-Invoice-Templates.md`, `docs/architecture/0020-Company-Billing-Details.md`, `e2e/invoices.spec.ts`, `supabase/functions/render-invoice/templates.test.ts`, `supabase/functions/render-invoice/view.test.ts`, `supabase/functions/render-invoice/view.ts`, `supabase/seeds/24_invoice_template_styles.sql`, `supabase/seeds/invoice_templates/tidy-team-classic.html`, `supabase/seeds/invoice_templates/tidy-team-modern.html`, `supabase/seeds/invoice_templates/tidy-team-two-tone.html`, `supabase/seeds/invoice_templates/tidy-team-bold-header.html`, `supabase/tests/database/invoice_templates_seed.test.sql`
     - Footer: `Refs: T3C-S103, T3C-B104, T3C-F107` + `Co-Authored-By`
  10. `fix(db): use Maids in Pink template for seeded invoice`
      - Stage: `AGENTS.md`, `docs/architecture/0006-Local-Seed-Data.md`, `e2e/invoices.spec.ts`, `supabase/config.jsonc`, `supabase/seeds/23_invoices.sql`, `supabase/seeds/24_invoice_template_styles.sql`, `supabase/tests/database/invoices_seed.test.sql`
      - Footer: `Refs: T3C-B101, T3C-F107` + `Co-Authored-By`
  11. `chore(db): rename Tidy Team billing name to Dally Summers`
      - Stage: `docs/architecture/0020-Company-Billing-Details.md`, `e2e/invoices.spec.ts`, `supabase/seeds/22_company_billing_details.sql`, `supabase/tests/database/company_billing_details_seed.test.sql`
      - Footer: `Refs: T3C-S103` + `Co-Authored-By`
