# T3C-B85, T3C-S86, T3C-F87 Billed-to invoice templates and redesigned defaults

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every new file below is given in full and every edit as an exact find and replace: copy them byte for byte. Note any pre-existing changes in `git status --short` (for example `package.json`, `deno.lock` or untracked plans) and never stage or overwrite them.

## User stories

- **T3C-B85** (Invoice Templates / Addt'l Field - Billed To, Highest): As developer, I should be able to store a new field: `company_billed_to_id`.
- **T3C-S86** (Invoice Templates / Imitate Templates, High): As developer, I should revise the invoice templates to look similar to what we currently use.
- **T3C-F87** (Invoice Templates / Use default templates, High): As operations, when creating an invoice on a matching template with matching `company_billed_to_id`, it should utilize the invoice template rather than the default.

## Why

Until now, `invoice_templates` could only vary by issuing company (`company_id`), `variant`, and `version`. When The Tidy Team bills a client versus a subcontractor partner such as Maids in Pink, operations needs distinct invoice layouts that match the company's real-world invoices (`TTC - Invoice.pdf` for client/default invoices and `MIP Invoice_Nov. 09-13.pdf` when billing Maids in Pink) and automatically select the `company_billed_to_id`-specific template instead of the generic default whenever one exists.

## Facts (verified 2026-12-18)

1. Verified at commit `1c18a09` on `feat/T3C-B82-F83-Company-Icon` (the branch where `T3C-B82` and `T3C-F83` landed; working tree has pre-existing uncommitted edits in `package.json`, `deno.lock`, `.claude/plans/T3C-NNN-Job-List-Search-Sort-Notes-Show.md`, plus untracked plans and `e2e/demo/`).
2. `supabase/config.jsonc:48` runs PostgreSQL major version `17` (supports `UNIQUE NULLS NOT DISTINCT`). Lines `82-107` list seed files ending with `./seeds/23_invoices.sql` and `./seeds/24_invoice_template_styles.sql`.
3. `supabase/migrations/` ends at `0081_get_invoices_columns.sql`.
4. `supabase/migrations/0055_invoice_templates.sql:3-18` created `public.invoice_templates`; `0078_invoices_billing.sql:9-15` added `variant` and constraint `invoice_templates_company_id_variant_version_key unique (company_id, variant, version)`.
5. `supabase/migrations/0079_invoice_cleaning_jobs.sql:6-32` defines `public.invoices_check_links()`, which checks `v_template_company <> new.issued_by_company_id` and `v_template_draft`.
6. Seeded company UUIDs (`supabase/seeds/02_companies.sql:10-13`):
   - `b0000000-0000-0000-0000-000000000001` — `The Tidy Team`
   - `b0000000-0000-0000-0000-000000000003` — `Maids in Pink`
   - `b0000000-0000-0000-0000-000000000004` — `Diamond MIP`
7. `supabase/seeds/21_invoice_templates.sql:810-814` uses `on conflict (company_id, variant, version) do update`.
8. `supabase/seeds/23_invoices.sql:28-29` joins `public.invoice_templates t on t.company_id = 'b0000000-0000-0000-0000-000000000001' and t.variant = 'classic' and t.version = 1 and not t.draft`.
9. `supabase/seeds/24_invoice_template_styles.sql:12-15` and `2065-2068` insert The Tidy Team's four styles (`classic`, `modern`, `two-tone`, `bold-header`) using `on conflict (company_id, variant, version) do update`.
10. `supabase/functions/render-invoice/view.ts:96-103` maps `input.lines` to `{ description, quantity, unit_price, amount }` (no `position` field yet).
11. `supabase/functions/render-invoice/index.ts:250-260` resolves a draft's template using `.eq('company_id', issuerId).eq('variant', draft.variant).eq('draft', false).order('version', { ascending: false }).limit(1).maybeSingle()`.
12. `supabase/functions/render-invoice/index.test.ts:68-98` defines `fakeDb(tables, rpcResult, storageList)` where `.eq()` and `.order()` ignore filter values and return `tables[table]`.
13. `supabase/functions/render-invoice/templates.test.ts:9-257` asserts:
    - no template contains `paid` or `stamp` (case-insensitive, line `172`);
    - every Tidy Team style shows `Due date: December 15, 2026` (line `131`), `Terms and Conditions` with `class="terms_and_conditions"` (lines `173-174`), `It was great doing business with you!`, `Business No.: 750172363`, `License No.: 750172363-RT0001` (lines `107-109`), and `<img class="logo"` when `hasLogo: true` (line `251`);
    - `24_invoice_template_styles.sql` matches the four `tidy-team-<variant>.html` files byte for byte (lines `234-246`).
14. `supabase/tests/database/invoice_templates_seed.test.sql:5-113` expects `6::bigint` seeded templates total and `6::bigint` wrapping `<img class="logo"` in `{{#has_logo}}`.
15. `src/features/invoices/api/fetchIssuerTemplates.ts:6-33` selects `'id, variant, version'` from `invoice_templates` for `companyId` and deduplicates by `variant`.
16. `src/features/invoices/hooks/useIssuerTemplates.ts:7-12` calls `fetchIssuerTemplates(supabase, companyId)` under `invoiceKeys.templates(companyId ?? '')` (`src/features/invoices/utils/invoiceKeys.ts:15`).
17. `src/features/invoices/api/fetchInvoice.ts:9-36` selects `invoice_templates(variant)`.
18. `src/features/invoices/components/InvoiceForm.tsx:149-211` calls `useIssuerTemplates(issuerId)`, falls back `variant` to `available[0]?.variant` when missing, and (`271-285`) passes `templates.data?.find((row) => row.variant === all.variant)` to `saveInvoice`.
19. `src/features/invoices/utils/invoiceForm.ts:15-22, 51-61` sets `DEFAULT_INVOICE_NOTES` and `DEFAULT_INVOICE_TERMS` on `newInvoiceValues()`. `src/features/invoices/pages/InvoiceShow.tsx:158-169` falls back to `DEFAULT_INVOICE_NOTES` and `DEFAULT_INVOICE_TERMS` when an invoice has null notes/terms.

## Decisions already made (do not reopen)

- **Schema (`T3C-B85`):** Add nullable `company_billed_to_id uuid references public.companies (id)` to `public.invoice_templates`, with check constraint `company_billed_to_id is distinct from company_id` and `unique nulls not distinct (company_id, company_billed_to_id, variant, version)`. Update `invoices_check_links()` so a template with a non-null `company_billed_to_id` can only be used by an invoice whose `bill_to_company_id` matches it (a template with `company_billed_to_id is null` remains valid for any client or company).
- **Tidy Team templates (`T3C-S86`):**
  - Update `tidy-team-classic.html` (`company_billed_to_id = null`, the default style) to match `/Users/lonewanderer27/Downloads/TTC - Invoice.pdf` (crest logo + issuer address left, `INVOICE` + `Invoice#` right, `Bill To:` left and `Invoice Date:`/`Due date:` right, solid dark table header with `#`, `Item Description`, `Qty`, `Rate`, `Amount`, right-aligned `Sub Total` / `GST` / `TOTAL`, stacked `Notes` with default Business/License numbers and `Terms and Conditions`; no third-party watermark). Keep `modern`, `two-tone`, and `bold-header` as optional styles.
  - Add `tidy-team-to-maids-in-pink.html` (`company_id = The Tidy Team`, `company_billed_to_id = Maids in Pink`, `variant = 'classic'`, `version = 1`, `draft = false`) matching `/Users/lonewanderer27/Downloads/MIP Invoice_Nov. 09-13.pdf` (vibrant pink `#ed4b73` `THE TIDY TEAM` wordmark + `Professional • Reliable • Insured` left, bold `INVOICE` right, two-column `Billed To :` and `From :`, pink-header black-bordered table, `Subtotal` / `GST` / pink `TOTAL DUE` bar, `PAYMENT TERMS` referencing `{{invoice_number}}`, and `Thank you for your business!` + partner-rate default note). Because the PDF has no crest logo, `tidy-team-to-maids-in-pink.html` omits `<img>`; `invoice_templates_seed.test.sql` checks `{{#has_logo}}` on the 6 general (`company_billed_to_id is null`) templates.
  - Keep the existing `invoice_lines` (`description`, `quantity`, `unit_price`) and `invoices` totals (`subtotal`, `gst_percent`, `gst_amount`, `total`) schema rather than adding `Tip`, `Total Manpower Hours`, or separate per-line job/address columns. Add 1-based `position` to `buildView()` lines in `render-invoice/view.ts` for the `#` column in `tidy-team-classic.html`.
- **Template selection & Style picker (`T3C-F87`):**
  - `fetchIssuerTemplates(client, companyId, billToCompanyId?)` returns one effective template per `variant`: when `billToCompanyId` is provided, a non-draft template with `company_billed_to_id = billToCompanyId` overrides the `company_billed_to_id is null` template of the same `variant`, while other styles remain selectable.
  - In `InvoiceForm`, when `billToCompanyId` changes (or on initial Create prefill) and a matching `company_billed_to_id` template exists for `(issuerId, billToCompanyId)`, auto-select that matching template's `variant`. When switching away from a company that had a matching template to a client or another company without one, reset to `available[0]?.variant` (`classic`). Never overwrite a saved draft's `variant` on `InvoiceEdit` initial load.
  - On Create (`invoiceId === null`), when the active template has `company_billed_to_id !== null` and `notes` / `terms_and_conditions` are still equal to `DEFAULT_INVOICE_NOTES` / `DEFAULT_INVOICE_TERMS`, clear them to `''` so the template's own `{{^notes}}` and `{{^terms_and_conditions}}` defaults render (and restore `DEFAULT_INVOICE_NOTES` / `DEFAULT_INVOICE_TERMS` if switching back while blank). `InvoiceShow` displays `'Template default'` when a `company_billed_to_id` template was used and `notes` or `terms_and_conditions` is null.
  - In `render-invoice` `loadDraft`, look up `(company_id = issuerId, company_billed_to_id = billToCompanyId, variant = draft.variant, draft = false)` first when `billToCompanyId` is set, falling back to `company_billed_to_id is null`.
- **Clean branch & seed generation:** Work on a new feature branch `feat/T3C-B85-S86-F87-Billed-To-Templates` from the current branch (which already contains `T3C-B82`/`T3C-F83`). Keep `24_invoice_template_styles.sql` verbatim-synced with the HTML files using Python heredoc generation.

### Open questions (do not block)

- **Hosted (UAT / prod) templates:** `supabase/seeds/` only runs locally (`pnpm db:reset`). Once Finance approves the production HTML templates, insert or update the equivalent rows in UAT/prod via SQL/Studio, keeping `company_billed_to_id` pointing to UAT/prod's `Maids in Pink` company UUID.
- **Line descriptions on MIP partner invoices:** Operations can enter or prefill cleaning job descriptions (date, customer, address) in `description` and hours in `quantity` if desired; no DB change is required.

## Out of scope

- Adding `Tip`, `Total Manpower Hours`, or dedicated `service_date` / `service_address` columns to `invoices` or `invoice_lines`.
- Removing or redesigning `modern`, `two-tone`, `bold-header`, `maids-in-pink.html`, or `diamond-mip.html`.
- An in-app invoice template HTML editor UI.

## Steps

### Phase 1: Database schema, trigger, and pgTAP tests (`T3C-B85`)

#### Step 0. Branch and preconditions

```bash
git checkout -b feat/T3C-B85-S86-F87-Billed-To-Templates
ls supabase/migrations/0081_get_invoices_columns.sql supabase/seeds/24_invoice_template_styles.sql supabase/functions/render-invoice/index.ts
docker ps --format '{{.Names}}' | grep supabase_db_dispatch-tracker
deno --version | head -n 1
git status --short
```

**Expect:**
- switched to new branch `feat/T3C-B85-S86-F87-Billed-To-Templates`
- all three paths listed
- `supabase_db_dispatch-tracker` running (if not, run `pnpm db:start` and repeat)
- line starting with `deno 2.`
- note any pre-existing dirty files in `git status --short` (`package.json`, `deno.lock`, etc.) and do not touch or stage them.

**Otherwise stop and report.**

#### Step 1. Create migration `supabase/migrations/0082_invoice_templates_billed_to.sql`

Create `supabase/migrations/0082_invoice_templates_billed_to.sql` with exact content:

```sql
-- 0082_invoice_templates_billed_to: allow an invoice template to target a specific billed company
-- (T3C-B85), e.g. The Tidy Team billing Maids in Pink, while keeping company_billed_to_id null for
-- the issuing company's general/client templates.

alter table public.invoice_templates
  add column company_billed_to_id uuid references public.companies (id);

alter table public.invoice_templates
  add constraint invoice_templates_billed_to_not_issuer
    check (company_billed_to_id is distinct from company_id);

alter table public.invoice_templates
  drop constraint invoice_templates_company_id_variant_version_key;

alter table public.invoice_templates
  add constraint invoice_templates_company_billed_to_variant_version_key
    unique nulls not distinct (company_id, company_billed_to_id, variant, version);

create index invoice_templates_company_billed_to_id_idx
  on public.invoice_templates (company_billed_to_id);

-- Enforce billed-company match when a template specifies company_billed_to_id.
create or replace function public.invoices_check_links()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_template_company   uuid;
  v_template_billed_to uuid;
  v_template_draft     boolean;
begin
  if tg_op = 'INSERT'
     or new.issued_by_company_id is distinct from old.issued_by_company_id
     or new.invoice_template_id is distinct from old.invoice_template_id
     or new.bill_to_company_id is distinct from old.bill_to_company_id
     or new.client_id is distinct from old.client_id then
    select company_id, company_billed_to_id, draft
      into v_template_company, v_template_billed_to, v_template_draft
      from public.invoice_templates
     where id = new.invoice_template_id;
    if v_template_company is not null and v_template_company <> new.issued_by_company_id then
      raise exception 'invoice template % does not belong to the issuing company %', new.invoice_template_id, new.issued_by_company_id
        using errcode = 'check_violation';
    end if;
    if (tg_op = 'INSERT' or new.invoice_template_id is distinct from old.invoice_template_id) and v_template_draft then
      raise exception 'invoice template % is a draft and cannot be used for an invoice', new.invoice_template_id
        using errcode = 'check_violation';
    end if;
    if v_template_billed_to is not null
       and new.bill_to_company_id is distinct from v_template_billed_to then
      raise exception 'invoice template % is for billed company %', new.invoice_template_id, v_template_billed_to
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;
```

#### Step 2. Update `on conflict` and joins in `supabase/seeds/21_invoice_templates.sql` and `supabase/seeds/23_invoices.sql`

Edit `supabase/seeds/21_invoice_templates.sql`:

- Find (around line 810):
```sql
join public.companies c on c.name = v.company_name
on conflict (company_id, variant, version) do update
  set template = excluded.template
```
- Replace with:
```sql
join public.companies c on c.name = v.company_name
on conflict (company_id, company_billed_to_id, variant, version) do update
  set template = excluded.template
```

Edit `supabase/seeds/23_invoices.sql`:

- Find (around line 28):
```sql
join public.invoice_templates t
  on t.company_id = 'b0000000-0000-0000-0000-000000000001' and t.variant = 'classic' and t.version = 1 and not t.draft
on conflict (id) do nothing;
```
- Replace with:
```sql
join public.invoice_templates t
  on t.company_id = 'b0000000-0000-0000-0000-000000000001' and t.company_billed_to_id is null and t.variant = 'classic' and t.version = 1 and not t.draft
on conflict (id) do nothing;
```

#### Step 3. Update pgTAP tests for `company_billed_to_id`

Edit `supabase/tests/database/invoice_templates.test.sql`:

- Find (line 5):
```sql
select plan(31);
```
- Replace with:
```sql
select plan(37);
```

- Find (lines 167-172):
```sql
select is(
  (select max(version) from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001' and not draft),
  2,
  'the current template is the highest non-draft version, locked or not'
);
```
- Replace with:
```sql
select is(
  (select max(version) from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001' and not draft),
  2,
  'the current template is the highest non-draft version, locked or not'
);

-- company_billed_to_id constraints and uniqueness (T3C-B85).
select is(
  (select company_billed_to_id from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 1),
  null::uuid,
  'company_billed_to_id is null by default'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, company_billed_to_id, template) values ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Self</p>')$$,
  '23514',
  null,
  'company_billed_to_id cannot equal company_id'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, company_billed_to_id, template) values ('c0000000-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999999', '<p>Missing</p>')$$,
  '23503',
  null,
  'company_billed_to_id must exist in companies'
);

select lives_ok(
  $$insert into public.invoice_templates (company_id, company_billed_to_id, template, draft) values ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', '<p>Billed Co 2</p>', false)$$,
  'a company can have a billed-to template alongside its general template of the same variant and version'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, company_billed_to_id, template) values ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', '<p>Dup Billed Co 2</p>')$$,
  '23505',
  null,
  'a company cannot have two templates with the same company_billed_to_id, variant and version'
);

select throws_ok(
  $$insert into public.invoices (issued_by_company_id, client_id, invoice_template_id, invoice_number)
    select 'c0000000-0000-0000-0000-000000000001', c.id, t.id, 'TC-MISMATCH-01'
      from public.clients c, public.invoice_templates t
     where t.company_id = 'c0000000-0000-0000-0000-000000000001'
       and t.company_billed_to_id = 'c0000000-0000-0000-0000-000000000002'
     limit 1$$,
  '23514',
  null,
  'a billed-company template cannot be used for a different billed party'
);
```

Wait: notice in that last `throws_ok` test, `invoice_templates.test.sql` does not insert a client in its fixture rows, so if there are no seeded clients when `invoice_templates.test.sql` runs in isolation, `from public.clients c` would insert 0 rows and NOT throw! Let's insert a fixture client or test using a dummy/inserted client inside `invoice_templates.test.sql`! Let's adjust that assertion cleanly:
Instead of relying on `public.clients`, insert `'c0000000-0000-0000-0000-000000000003'` as `bill_to_company_id` in `public.invoices` (since `c0000000-0000-0000-0000-000000000003` is already inserted in `invoice_templates.test.sql:26`)!
Use:

```sql
select throws_ok(
  $$insert into public.invoices (issued_by_company_id, bill_to_company_id, invoice_template_id, invoice_number)
    select 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', t.id, 'TC-MISMATCH-01'
      from public.invoice_templates t
     where t.company_id = 'c0000000-0000-0000-0000-000000000001'
       and t.company_billed_to_id = 'c0000000-0000-0000-0000-000000000002'$$,
  '23514',
  null,
  'a billed-company template cannot be used for a different billed company'
);
```

(Make sure `24_invoice_template_styles.sql` is ALSO temporarily updated or wait — in Phase 1 before Step 6, `db:reset` runs `24_invoice_template_styles.sql` which currently has `on conflict (company_id, variant, version)`! Because `0082` drops `invoice_templates_company_id_variant_version_key`, `24_invoice_template_styles.sql:2066` MUST also be updated to `on conflict (company_id, company_billed_to_id, variant, version)` right here in Step 2 so `db:reset` succeeds in Phase 1!)

Edit `supabase/seeds/24_invoice_template_styles.sql`:

- Find (line 2066):
```sql
on conflict (company_id, variant, version) do update
```
- Replace with:
```sql
on conflict (company_id, company_billed_to_id, variant, version) do update
```

**Gate (Phase 1):**

```bash
pnpm exec supabase db reset --yes && pnpm db:types
pnpm exec supabase test db supabase/tests/database/invoice_templates.test.sql supabase/tests/database/invoices.test.sql supabase/tests/database/rbac.test.sql
```

**Expect:**
- `db reset` succeeds cleanly and updates `src/types/database.types.ts` with `company_billed_to_id: string | null` on `invoice_templates`.
- `invoice_templates.test.sql` (37/37), `invoices.test.sql`, and `rbac.test.sql` all pass (`Result: PASS`).

---

### Phase 2: Revised Tidy Team default template & Maids in Pink billed-to template (`T3C-S86`)

#### Step 4. Add `position` to line view in `supabase/functions/render-invoice/view.ts` and test it

Edit `supabase/functions/render-invoice/view.ts`:

- Find (lines 96-103):
```ts
export function buildView(input: RenderInput): Record<string, unknown> {
  const lines = input.lines.map((line) => ({
    description: line.description,
    quantity: formatQuantity(line.quantity),
    unit_price: formatMoney(line.unit_price),
    amount: formatMoney(line.amount),
  }))
```
- Replace with:
```ts
export function buildView(input: RenderInput): Record<string, unknown> {
  const lines = input.lines.map((line, index) => ({
    position: String(index + 1),
    description: line.description,
    quantity: formatQuantity(line.quantity),
    unit_price: formatMoney(line.unit_price),
    amount: formatMoney(line.amount),
  }))
```

Edit `supabase/functions/render-invoice/view.test.ts`:

- Find (lines 167-176):
```ts
Deno.test('renderInvoice repeats the line section and escapes values', () => {
  const html = renderInvoice(
    '<title>{{invoice_number}}</title>{{#lines}}<tr><td>{{description}}</td><td>{{quantity}}</td><td>{{unit_price}}</td><td>{{amount}}</td></tr>{{/lines}}',
    input(),
  )
  assertStringIncludes(html, '<title>TT-20261201-01</title>')
  assertStringIncludes(html, '<td>Regular clean</td><td>2</td><td>$100.00</td><td>$200.00</td>')
  assertStringIncludes(html, '<td>Oven &lt;b&gt;</td><td>1.5</td>')
  assertEquals(html.includes('{{'), false)
})
```
- Replace with:
```ts
Deno.test('renderInvoice repeats the line section and escapes values', () => {
  const html = renderInvoice(
    '<title>{{invoice_number}}</title>{{#lines}}<tr><td>{{position}}</td><td>{{description}}</td><td>{{quantity}}</td><td>{{unit_price}}</td><td>{{amount}}</td></tr>{{/lines}}',
    input(),
  )
  assertStringIncludes(html, '<title>TT-20261201-01</title>')
  assertStringIncludes(
    html,
    '<td>1</td><td>Regular clean</td><td>2</td><td>$100.00</td><td>$200.00</td>',
  )
  assertStringIncludes(html, '<td>2</td><td>Oven &lt;b&gt;</td><td>1.5</td>')
  assertEquals(html.includes('{{'), false)
})
```

#### Step 5. Revise `supabase/seeds/invoice_templates/tidy-team-classic.html` (`TTC - Invoice.pdf` look)

Overwrite `supabase/seeds/invoice_templates/tidy-team-classic.html` in full:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_title}}</title>
    <style>
      /* The Tidy Team invoice, Classic default style (T3C-S86). Matches the TTC client invoice
         layout: crest logo and issuer block top-left, INVOICE title and number top-right, Bill To
         and dates row, solid black line-item header bar, clean totals, stacked Notes and Terms and
         Conditions. No scripts; font and logo load from {{assets_url}}. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --ink: #111111;
        --muted: #555555;
        --rule: #dcdcdc;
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

      .issuer-block {
        max-width: 58%;
      }

      .logo {
        display: block;
        max-width: 54mm;
        max-height: 44mm;
      }

      .sender {
        color: var(--ink);
        font-size: 10.5pt;
        font-weight: 700;
      }

      .logo + .sender {
        margin-top: 3mm;
      }

      .issuer-block p:not(.sender) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .title {
        text-align: right;
      }

      .title h1 {
        font-size: 28pt;
        font-weight: 400;
        letter-spacing: 0.02em;
        line-height: 1.05;
        text-transform: uppercase;
      }

      .inv-number {
        margin-top: 1.5mm;
        font-size: 10pt;
        font-variant-numeric: tabular-nums;
      }

      .inv-number strong {
        font-weight: 700;
      }

      .details-row {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: var(--gap);
        margin-top: 9mm;
      }

      .party {
        flex: 1 1 0;
        min-width: 0;
      }

      .party .label {
        color: var(--muted);
        font-size: 9.5pt;
      }

      .party .name {
        margin-top: 0.5mm;
        font-size: 12pt;
        font-weight: 500;
      }

      .party p:not(.label):not(.name) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .meta {
        text-align: right;
      }

      .meta p {
        display: flex;
        justify-content: flex-end;
        gap: 4mm;
      }

      .meta span:first-child {
        color: var(--muted);
      }

      .meta span:last-child {
        min-width: 30mm;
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
        padding: 2.2mm 2.5mm;
        background: var(--ink);
        color: #fff;
        font-size: 9.5pt;
        font-weight: 500;
        text-align: left;
      }

      .lines td {
        padding: 3mm 2.5mm;
        border-bottom: 1px solid var(--rule);
        vertical-align: top;
      }

      .lines tbody tr:last-child td {
        border-bottom: 1.5px solid var(--ink);
      }

      .lines th.idx,
      .lines td.idx {
        width: 8%;
        text-align: center;
        font-variant-numeric: tabular-nums;
      }

      .lines .desc {
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 15%;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.qty,
      .lines td.qty {
        width: 10%;
      }

      .summary {
        display: flex;
        justify-content: flex-end;
        margin-top: 4mm;
        break-inside: avoid;
      }

      .summary > div {
        width: 44%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1.5mm 2.5mm;
        font-weight: 400;
      }

      .totals th {
        color: var(--muted);
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2.5mm;
        color: var(--ink);
        font-size: 11pt;
        font-weight: 700;
      }

      .extras {
        margin-top: 10mm;
      }

      .extras > div + div {
        margin-top: 6mm;
      }

      .extras > div {
        break-inside: avoid;
      }

      .extras .label {
        color: var(--muted);
        font-size: 10pt;
        font-weight: 500;
      }

      .extras .text {
        margin-top: 1.5mm;
        color: var(--ink);
        font-size: 9.5pt;
        white-space: pre-line;
        overflow-wrap: anywhere;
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
        .details-row {
          flex-direction: column;
          align-items: flex-start;
        }

        .issuer-block {
          max-width: 100%;
        }

        .title,
        .meta {
          text-align: left;
        }

        .meta p {
          justify-content: flex-start;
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
        <div class="issuer-block">
          {{#has_logo}}
          <img class="logo" src="{{assets_url}}/logo.png" alt="" />
          {{/has_logo}}
          <p class="sender">{{company_name}}</p>
          {{#company_address}}
          <p>{{company_address}}</p>
          {{/company_address}} {{#invoice_email}}
          <p>{{invoice_email}}</p>
          {{/invoice_email}} {{#company_contact_no}}
          <p>{{company_contact_no}}</p>
          {{/company_contact_no}}
        </div>
        <div class="title">
          <h1>Invoice</h1>
          {{#invoice_number}}
          <p class="inv-number"><strong>Invoice#</strong> {{invoice_number}}</p>
          {{/invoice_number}}
        </div>
      </header>

      <section class="details-row">
        <div class="party">
          <p class="label">Bill To:</p>
          <p class="name">{{billing_name}}</p>
          {{#billing_address}}
          <p>{{billing_address}}</p>
          {{/billing_address}} {{#billing_email}}
          <p>{{billing_email}}</p>
          {{/billing_email}} {{#billing_contact_no}}
          <p>{{billing_contact_no}}</p>
          {{/billing_contact_no}}
        </div>
        <div class="meta">
          <p><span>Invoice Date:</span> <span>{{date_today}}</span></p>
          {{#due_date}}
          <p><span>Due date:</span> <span>{{due_date}}</span></p>
          {{/due_date}}
        </div>
      </section>

      <table class="lines">
        <thead>
          <tr>
            <th class="idx" scope="col">#</th>
            <th class="desc" scope="col">Item Description</th>
            <th class="num qty" scope="col">Qty</th>
            <th class="num" scope="col">Rate</th>
            <th class="num" scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#lines}}
          <tr>
            <td class="idx">{{position}}</td>
            <td class="desc">{{description}}</td>
            <td class="num qty">{{quantity}}</td>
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
                <th scope="row">Sub Total</th>
                <td>{{subtotal}}</td>
              </tr>
              <tr>
                <th scope="row">GST ({{gst_percent}}%)</th>
                <td>{{gst_amount}}</td>
              </tr>
              <tr class="grand">
                <th scope="row">TOTAL</th>
                <td>{{total_due}}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="extras">
        <div>
          <p class="label">Notes</p>
          {{#notes}}
          <p class="text">{{notes}}</p>
          {{/notes}} {{^notes}}
          <p class="text">It was great doing business with you!</p>
          <p class="text">Business No.: 750172363<br />License No.: 750172363-RT0001</p>
          {{/notes}}
        </div>
        {{^voided}}
        <div class="terms_and_conditions">
          <p class="label">Terms and Conditions</p>
          {{#terms_and_conditions}}
          <p class="text">{{terms_and_conditions}}</p>
          {{/terms_and_conditions}} {{^terms_and_conditions}}
          <p class="text">Please make the payment by the due date.</p>
          {{/terms_and_conditions}}
        </div>
        {{/voided}}
      </section>

      {{#voided}}
      <p class="void">Void</p>
      {{/voided}}
    </main>
  </body>
</html>
```

#### Step 6. Create `supabase/seeds/invoice_templates/tidy-team-to-maids-in-pink.html` (`MIP Invoice_Nov. 09-13.pdf` look)

Create `supabase/seeds/invoice_templates/tidy-team-to-maids-in-pink.html` in full:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_title}}</title>
    <style>
      /* The Tidy Team -> Maids in Pink invoice template (T3C-S86). Matches the MIP partner
         invoice layout: coral-pink wordmark and tagline top-left, bold INVOICE top-right, two-column
         Billed To and From blocks, pink-header black-bordered line table, pink TOTAL DUE bar,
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

      .doc-title {
        color: #2b2b2b;
        font-size: 34pt;
        font-weight: 800;
        letter-spacing: 0.02em;
        line-height: 1;
        text-transform: uppercase;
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

      .lines .desc {
        text-align: left;
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 15%;
        text-align: center;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.qty,
      .lines td.qty {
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
        <h1 class="doc-title">Invoice</h1>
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
          <div class="meta">
            {{#invoice_number}}
            <p><span>Invoice #:</span> <span>{{invoice_number}}</span></p>
            {{/invoice_number}}
            <p><span>Invoice date:</span> <span>{{date_today}}</span></p>
            {{#due_date}}
            <p><span>Due date:</span> <span>{{due_date}}</span></p>
            {{/due_date}}
          </div>
        </div>
      </section>

      <table class="lines">
        <thead>
          <tr>
            <th class="desc" scope="col">Description</th>
            <th class="num qty" scope="col">Qty</th>
            <th class="num" scope="col">Rate</th>
            <th class="num" scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#lines}}
          <tr>
            <td class="desc">{{description}}</td>
            <td class="num qty">{{quantity}}</td>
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
                <th scope="row">Subtotal</th>
                <td>{{subtotal}}</td>
              </tr>
              <tr>
                <th scope="row">GST {{gst_percent}}%</th>
                <td>{{gst_amount}}</td>
              </tr>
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
          <p class="text">Payment is due upon receipt.{{#invoice_number}} Please reference invoice <strong>{{invoice_number}}</strong> with payment.{{/invoice_number}}</p>
          {{/terms_and_conditions}}
        </div>
        {{/voided}}
        <div>
          <p class="thanks-heading">Thank you for your business!</p>
          {{#notes}}
          <p class="text notes-body">{{notes}}</p>
          {{/notes}} {{^notes}}
          <p class="text notes-body">This invoice reflects the regular-cleaning partner rate of $30.00 and move-in / move-out cleaning partner rate of $32.00 per manpower hour. GST has been added.</p>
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

#### Step 7. Regenerate `supabase/seeds/24_invoice_template_styles.sql` and update Deno & pgTAP template tests

Format the two HTML files first with Prettier so the seed copy is formatted identically, then generate `supabase/seeds/24_invoice_template_styles.sql` directly from the five HTML files (`tidy-team-{classic,modern,two-tone,bold-header}.html` with `company_billed_to_id = null` and `tidy-team-to-maids-in-pink.html` with `company_billed_to_id = 'b0000000-0000-0000-0000-000000000003'` and `variant = 'classic'`):

```bash
pnpm exec prettier --write supabase/seeds/invoice_templates/tidy-team-classic.html supabase/seeds/invoice_templates/tidy-team-to-maids-in-pink.html
python3 - <<'PY'
from pathlib import Path

SEEDS = Path('supabase/seeds')
TEMPLATES = SEEDS / 'invoice_templates'

rows = [
    ('classic', None, TEMPLATES / 'tidy-team-classic.html'),
    ('modern', None, TEMPLATES / 'tidy-team-modern.html'),
    ('two-tone', None, TEMPLATES / 'tidy-team-two-tone.html'),
    ('bold-header', None, TEMPLATES / 'tidy-team-bold-header.html'),
    ('classic', 'b0000000-0000-0000-0000-000000000003', TEMPLATES / 'tidy-team-to-maids-in-pink.html'),
]

header = """-- Local development seed: invoice template styles. NEVER run against a hosted project.

-- The Tidy Team's four general invoice styles (classic, modern, two-tone, bold-header) plus its
-- Maids in Pink billed-to template (company_billed_to_id = b0000000-0000-0000-0000-000000000003),
-- each version 1, approved (draft = false) and not locked. Each page is a verbatim copy of
-- supabase/seeds/invoice_templates/*.html, which is the file to edit; the Deno test
-- supabase/functions/render-invoice/templates.test.ts fails when a copy here differs from its file.
-- Runs after 21_invoice_templates.sql and 23_invoices.sql. A locked row is left as it is.
-- Safe to run more than once.
insert into public.invoice_templates as t (company_id, company_billed_to_id, variant, version, draft, template)
select 'b0000000-0000-0000-0000-000000000001', v.company_billed_to_id, v.variant, 1, false, v.template
from (values
"""

entries = []
for variant, billed_to, path in rows:
    html = path.read_text()
    billed_sql = 'null::uuid' if billed_to is None else f"'{billed_to}'::uuid"
    entries.append(f"  ('{variant}', {billed_sql}, $html${html}$html$)")

footer = """
) as v (variant, company_billed_to_id, template)
on conflict (company_id, company_billed_to_id, variant, version) do update
  set template = excluded.template
  where not t.locked and t.template is distinct from excluded.template;
"""

(SEEDS / '24_invoice_template_styles.sql').write_text(header + ',\n'.join(entries) + footer)
PY
```

Edit `supabase/functions/render-invoice/templates.test.ts`:

- Find (lines 234-246):
```ts
Deno.test('the seed holds every page unchanged', async () => {
  const sql = await Deno.readTextFile(new URL('24_invoice_template_styles.sql', SEEDS))
  const blocks = new Map(
    [...sql.matchAll(/\('([a-z-]+)', \$html\$([\s\S]*?)\$html\$\)/g)].map(([, v, html]) => [
      v,
      html,
    ]),
  )
  assertEquals([...blocks.keys()], VARIANTS)
  for (const variant of VARIANTS) {
    assert(blocks.get(variant) === (await readPage(variant)), `${variant} differs from its file`)
  }
})
```
- Replace with:
```ts
Deno.test('the seed holds every page unchanged', async () => {
  const sql = await Deno.readTextFile(new URL('24_invoice_template_styles.sql', SEEDS))
  const entries = [
    ...sql.matchAll(
      /\('([a-z-]+)', (null::uuid|'[0-9a-f-]+'::uuid), \$html\$([\s\S]*?)\$html\$\)/g,
    ),
  ].map(([, variant, billedTo, html]) => ({
    key: `${variant}:${billedTo === 'null::uuid' ? 'default' : billedTo}`,
    html,
  }))
  const expectedFiles: Array<[string, string]> = [
    ...VARIANTS.map((variant): [string, string] => [
      `${variant}:default`,
      `invoice_templates/tidy-team-${variant}.html`,
    ]),
    [
      "classic:'b0000000-0000-0000-0000-000000000003'::uuid",
      'invoice_templates/tidy-team-to-maids-in-pink.html',
    ],
  ]
  assertEquals(
    entries.map((e) => e.key),
    expectedFiles.map(([k]) => k),
  )
  for (const [key, relPath] of expectedFiles) {
    const entry = entries.find((e) => e.key === key)
    assert(entry?.html === (await Deno.readTextFile(new URL(relPath, SEEDS))), `${relPath} differs`)
  }
})

Deno.test('tidy-team-to-maids-in-pink renders with 1, 8, and 40 lines and optional sections', async () => {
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
  const shortText = text(shortHtml)
  assertStringIncludes(shortText, 'Maids in Pink')
  assertStringIncludes(shortText, 'Payment is due upon receipt.')
  assertStringIncludes(shortText, 'Please reference invoice TT-20261201-01 with payment.')
  assertStringIncludes(shortText, 'Thank you for your business!')
  assertStringIncludes(shortText, 'regular-cleaning partner rate of $30.00')

  const fullHtml = renderInvoice(page, input(FULL))
  assertEquals(rowCount(fullHtml), 8)
  const fullText = text(fullHtml)
  assertStringIncludes(fullText, 'Gate code 1234.')
  assertStringIncludes(fullText, 'Payment within 14 days.')
  assert(!fullText.includes('regular-cleaning partner rate'), 'default note shown with custom notes')

  const voidHtml = renderInvoice(page, input({ lines: makeLines(40), voided: true }))
  assertEquals(rowCount(voidHtml), 40)
  assertMatch(voidHtml, /<p class="void">Void<\/p>/)
  assert(!text(voidHtml).includes('Payment is due upon receipt'), 'void invoice shows terms')
})
```

Edit `supabase/tests/database/invoice_templates_seed.test.sql`:

- Find (lines 5-37):
```sql
select plan(17);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP')),
  6::bigint,
  'seed creates four templates for The Tidy Team and one for each other company'
);

select is(
  (select count(*) from public.companies c where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP') and not exists (select 1 from public.invoice_templates t where t.company_id = c.id)),
  0::bigint,
  'every company has a template'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id
    where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP')
      and t.template ilike '<!doctype html>%' and t.template ilike '%</html>%' and t.template ilike '%<style>%'),
  6::bigint,
  'every seeded template is a full HTML page with its CSS inside'
);

select is(
  (select count(*) from public.companies c join public.company_billing_details b on b.company_id = c.id where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP') and b.invoice_email is not null and b.gst_percent is not null),
  3::bigint,
  'every seeded company has an invoice email and GST rate'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP') and t.version = 1 and t.draft = false and t.locked = false),
  6::bigint,
  'every seeded template is version 1, approved and not locked'
);
```
- Replace with:
```sql
select plan(18);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP')),
  7::bigint,
  'seed creates four general templates plus the Maids in Pink template for The Tidy Team and one for each other company'
);

select is(
  (select count(*) from public.companies c where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP') and not exists (select 1 from public.invoice_templates t where t.company_id = c.id)),
  0::bigint,
  'every company has a template'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id
    where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP')
      and t.template ilike '<!doctype html>%' and t.template ilike '%</html>%' and t.template ilike '%<style>%'),
  7::bigint,
  'every seeded template is a full HTML page with its CSS inside'
);

select is(
  (select count(*) from public.companies c join public.company_billing_details b on b.company_id = c.id where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP') and b.invoice_email is not null and b.gst_percent is not null),
  3::bigint,
  'every seeded company has an invoice email and GST rate'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP') and t.version = 1 and t.draft = false and t.locked = false),
  7::bigint,
  'every seeded template is version 1, approved and not locked'
);
```

- Find (lines 66-114):
```sql
select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template like '%<title>{{invoice_title}}</title>%'
     and template like '%{{#lines}}%{{description}}%{{quantity}}%{{unit_price}}%{{amount}}%{{/lines}}%'),
  4::bigint,
  'every Tidy Team template is titled by the invoice number (or "Invoice #") and has a table of its lines'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template like '%{{#notes}}%' and template like '%{{#voided}}%' and template not ilike '%paid%'
     and template like '%{{^notes}}%It was great doing business with you!%'
     and template like '%Business No.: 750172363%' and template like '%License No.: 750172363-RT0001%'),
  4::bigint,
  'every Tidy Team template has the notes and void sections, the default note and no paid section'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template like '%{{#terms_and_conditions}}%'
     and template like '%class="terms_and_conditions"%'
     and template like '%Terms and Conditions%'
     and template like '%Please make the payment by the due date.%'),
  4::bigint,
  'every Tidy Team template has the Terms and Conditions block with its default text'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template ~ '<script|<link|@import'),
  0::bigint,
  'no Tidy Team template loads a script, a stylesheet or an import'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, variant, version, draft, template) values ('b0000000-0000-0000-0000-000000000001', 'modern', 1, false, '<p>Duplicate</p>')$$,
  '23505',
  null,
  'a second modern version 1 for The Tidy Team is rejected'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id
    where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP')
      and t.template like '%{{#has_logo}}%<img class="logo" src="{{assets_url}}/logo.png"%{{/has_logo}}%'),
  6::bigint,
  'every seeded template wraps its company logo image in {{#has_logo}}'
);
```
- Replace with:
```sql
select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template like '%<title>{{invoice_title}}</title>%'
     and template like '%{{#lines}}%{{description}}%{{quantity}}%{{unit_price}}%{{amount}}%{{/lines}}%'),
  5::bigint,
  'every Tidy Team template is titled by the invoice number (or "Invoice #") and has a table of its lines'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and company_billed_to_id is null
     and template like '%{{#notes}}%' and template like '%{{#voided}}%' and template not ilike '%paid%'
     and template like '%{{^notes}}%It was great doing business with you!%'
     and template like '%Business No.: 750172363%' and template like '%License No.: 750172363-RT0001%'),
  4::bigint,
  'every general Tidy Team template has the notes and void sections, the default note and no paid section'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and company_billed_to_id is null
     and template like '%{{#terms_and_conditions}}%'
     and template like '%class="terms_and_conditions"%'
     and template like '%Terms and Conditions%'
     and template like '%Please make the payment by the due date.%'),
  4::bigint,
  'every general Tidy Team template has the Terms and Conditions block with its default text'
);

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

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template ~ '<script|<link|@import'),
  0::bigint,
  'no Tidy Team template loads a script, a stylesheet or an import'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, variant, version, draft, template) values ('b0000000-0000-0000-0000-000000000001', 'modern', 1, false, '<p>Duplicate</p>')$$,
  '23505',
  null,
  'a second modern version 1 for The Tidy Team is rejected'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id
    where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP')
      and t.company_billed_to_id is null
      and t.template like '%{{#has_logo}}%<img class="logo" src="{{assets_url}}/logo.png"%{{/has_logo}}%'),
  6::bigint,
  'every general seeded template wraps its company logo image in {{#has_logo}}'
);
```

**Gate (Phase 2):**

```bash
pnpm exec supabase db reset --yes && pnpm db:types
pnpm exec supabase test db supabase/tests/database/invoice_templates_seed.test.sql
deno test --allow-env --allow-net --allow-read --node-modules-dir=none supabase/functions/render-invoice/
pnpm format:check
```

**Expect:**
- `db reset` succeeds cleanly.
- `invoice_templates_seed.test.sql` passes (18/18).
- All Deno tests in `supabase/functions/render-invoice/` pass.
- `prettier --check` passes on all modified files.

---

### Phase 3: Edge function & frontend `company_billed_to_id` template resolution (`T3C-F87`)

#### Step 8. Resolve `company_billed_to_id` templates in `supabase/functions/render-invoice/index.ts` and test it

Edit `supabase/functions/render-invoice/index.ts`:

- Find (lines 250-260):
```ts
  const { data: tpl, error: tplError } = await db
    .from('invoice_templates')
    .select('template')
    .eq('company_id', issuerId)
    .eq('variant', draft.variant)
    .eq('draft', false)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (tplError) throw new HttpError(500, tplError.message)
  if (!tpl) throw new HttpError(404, 'no approved template for that company and variant')
```
- Replace with:
```ts
  const template = await findDraftTemplate(db, issuerId, draft.variant, billToCompanyId)
```

- Find (line 268):
```ts
  return {
    template: tpl.template as string,
```
- Replace with:
```ts
  return {
    template,
```

- Find (line 224):
```ts
async function loadDraft(db: Db, draft: Record<string, unknown>): Promise<Rendered> {
```
- Replace with:
```ts
async function findDraftTemplate(
  db: Db,
  issuerId: string,
  variant: string,
  billToCompanyId: string | null,
): Promise<string> {
  if (billToCompanyId) {
    const { data: specific, error: specificError } = await db
      .from('invoice_templates')
      .select('template')
      .eq('company_id', issuerId)
      .eq('company_billed_to_id', billToCompanyId)
      .eq('variant', variant)
      .eq('draft', false)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (specificError) throw new HttpError(500, specificError.message)
    if (specific) return specific.template as string
  }

  const { data: fallback, error: fallbackError } = await db
    .from('invoice_templates')
    .select('template')
    .eq('company_id', issuerId)
    .is('company_billed_to_id', null)
    .eq('variant', variant)
    .eq('draft', false)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (fallbackError) throw new HttpError(500, fallbackError.message)
  if (!fallback) throw new HttpError(404, 'no approved template for that company and variant')
  return fallback.template as string
}

async function loadDraft(db: Db, draft: Record<string, unknown>): Promise<Rendered> {
```

Edit `supabase/functions/render-invoice/index.test.ts`:

- Find (lines 68-98):
```ts
function fakeDb(
  tables: Record<string, unknown>,
  rpcResult?: unknown,
  storageList: (prefix: string) => {
    data: Array<{ name: string }> | null
    error: unknown
  } = () => ({
    data: [],
    error: null,
  }),
) {
  return () =>
    ({
      from(table: string) {
        const chain: any = {
          select: () => chain,
          eq: () => chain,
          order: () => chain,
          limit: () => chain,
          maybeSingle: async () => ({ data: tables[table] ?? null, error: null }),
        }
        return chain
      },
      rpc: async () => ({ data: rpcResult, error: null }),
      storage: {
        from: () => ({
          list: async (prefix: string) => storageList(prefix),
        }),
      },
    }) as never
}
```
- Replace with:
```ts
function fakeDb(
  tables: Record<string, unknown>,
  rpcResult?: unknown,
  storageList: (prefix: string) => {
    data: Array<{ name: string }> | null
    error: unknown
  } = () => ({
    data: [],
    error: null,
  }),
) {
  return () =>
    ({
      from(table: string) {
        const eqFilters: Record<string, unknown> = {}
        const isFilters: Record<string, unknown> = {}
        const chain: any = {
          select: () => chain,
          eq: (col: string, val: unknown) => {
            eqFilters[col] = val
            return chain
          },
          is: (col: string, val: unknown) => {
            isFilters[col] = val
            return chain
          },
          order: () => chain,
          limit: () => chain,
          maybeSingle: async () => {
            const entry = tables[table] ?? null
            if (!Array.isArray(entry)) return { data: entry, error: null }
            const match = entry.find((row) => {
              const record = row as Record<string, unknown>
              return (
                Object.entries(eqFilters).every(([col, val]) => record[col] === val) &&
                Object.entries(isFilters).every(([col, val]) => record[col] === val)
              )
            })
            return { data: match ?? null, error: null }
          },
        }
        return chain
      },
      rpc: async () => ({ data: rpcResult, error: null }),
      storage: {
        from: () => ({
          list: async (prefix: string) => storageList(prefix),
        }),
      },
    }) as never
}
```

- Find (lines 460-465):
```ts
  const onStorageError = await handler(
    post(body),
    fakeDb(tables, priced, () => ({ data: null, error: { message: 'unavailable' } })),
  )
  assertEquals(onStorageError.status, 200)
  assertEquals((await onStorageError.json()).html, 'NONE')
})
```
- Replace with:
```ts
  const onStorageError = await handler(
    post(body),
    fakeDb(tables, priced, () => ({ data: null, error: { message: 'unavailable' } })),
  )
  assertEquals(onStorageError.status, 200)
  assertEquals((await onStorageError.json()).html, 'NONE')
})

Deno.test('a draft prefers the matching company_billed_to_id template over the default', async () => {
  const MIP = '00000000-0000-0000-0000-0000000000b1'
  const OTHER = '00000000-0000-0000-0000-0000000000b2'
  const db = fakeDb(
    {
      invoice_templates: [
        {
          company_id: ISSUER,
          company_billed_to_id: null,
          variant: 'classic',
          draft: false,
          template: 'DEFAULT:{{billing_name}}',
        },
        {
          company_id: ISSUER,
          company_billed_to_id: MIP,
          variant: 'classic',
          draft: false,
          template: 'MIP:{{billing_name}}',
        },
      ],
      company_billing_details: { invoice_email: 'b@t.test' },
      companies: { name: 'Maids in Pink', contact_no: null },
    },
    { gst_percent: 5, subtotal: 0, gst_amount: 0, total: 0, lines: [] },
  )

  const matched = await handler(
    post({
      draft: {
        issued_by_company_id: ISSUER,
        client_id: null,
        bill_to_company_id: MIP,
        variant: 'classic',
        invoice_date: '2026-12-01',
        lines: [],
      },
    }),
    db,
  )
  assertEquals((await matched.json()).html, 'MIP:Maids in Pink')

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
})
```

#### Step 9. Update `fetchIssuerTemplates`, `useIssuerTemplates`, `invoiceKeys`, and `fetchInvoice`

Overwrite `src/features/invoices/api/fetchIssuerTemplates.ts` in full:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import { compareVariants } from '@/features/invoices/utils/invoiceVariants'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/** The current template of one style: its highest approved (non-draft) version. */
export interface IssuerTemplate {
  id: string
  variant: string
  version: number
  company_billed_to_id: string | null
}

/**
 * The styles a company can issue with (0018): for each variant that has an approved row, the row
 * with the highest version. When `billToCompanyId` is given, a matching `company_billed_to_id`
 * template overrides the general (`null`) template of that variant. Sorted Classic, Modern,
 * Two-Tone, Bold Header, then any other.
 */
export async function fetchIssuerTemplates(
  client: AppSupabaseClient,
  companyId: string,
  billToCompanyId?: string,
): Promise<IssuerTemplate[]> {
  const { data, error } = await client
    .from('invoice_templates')
    .select('id, variant, version, company_billed_to_id')
    .eq('company_id', companyId)
    .eq('draft', false)
    .order('version', { ascending: false })
  throwIfError(error)

  const general = new Map<string, IssuerTemplate>()
  const specific = new Map<string, IssuerTemplate>()

  // Rows arrive newest version first, so the first row seen per variant/scope wins.
  for (const row of data ?? []) {
    if (row.company_billed_to_id === null) {
      if (!general.has(row.variant)) general.set(row.variant, row)
    } else if (billToCompanyId && row.company_billed_to_id === billToCompanyId) {
      if (!specific.has(row.variant)) specific.set(row.variant, row)
    }
  }

  const merged = new Map<string, IssuerTemplate>(general)
  for (const [variant, row] of specific) {
    merged.set(variant, row)
  }

  return [...merged.values()].sort((a, b) => compareVariants(a.variant, b.variant))
}
```

Edit `src/features/invoices/utils/invoiceKeys.ts`:

- Find (line 15):
```ts
  templates: (companyId: string) => [...invoiceKeys.all, 'templates', companyId] as const,
```
- Replace with:
```ts
  templates: (companyId: string, billToCompanyId?: string) =>
    [...invoiceKeys.all, 'templates', companyId, billToCompanyId ?? null] as const,
```

Overwrite `src/features/invoices/hooks/useIssuerTemplates.ts` in full:

```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchIssuerTemplates } from '@/features/invoices/api/fetchIssuerTemplates'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/**
 * The styles the issuing company can use, taking `billToCompanyId` overrides into account.
 * Nothing is asked until a company is chosen.
 */
export function useIssuerTemplates(companyId: string | undefined, billToCompanyId?: string) {
  return useQuery({
    queryKey: invoiceKeys.templates(companyId ?? '', billToCompanyId),
    queryFn: companyId
      ? () => fetchIssuerTemplates(supabase, companyId, billToCompanyId)
      : skipToken,
  })
}
```

Edit `src/features/invoices/api/fetchInvoice.ts`:

- Find (lines 9-14):
```ts
const INVOICE_SELECT =
  '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant), ' +
  'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
  'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name), ' +
  'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, schedule, description, rate, clients(name)))'
```
- Replace with:
```ts
const INVOICE_SELECT =
  '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant, company_billed_to_id), ' +
  'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
  'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name), ' +
  'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, schedule, description, rate, clients(name)))'
```

- Find (line 31):
```ts
  invoice_templates: { variant: string } | null
```
- Replace with:
```ts
  invoice_templates: { variant: string; company_billed_to_id?: string | null } | null
```

#### Step 10. Update `InvoiceForm.tsx` and `InvoiceShow.tsx`

Edit `src/features/invoices/components/InvoiceForm.tsx`:

- Find (lines 36-40):
```ts
import {
  DEFAULT_ISSUER_NAME,
  toDraft,
  toSaveInput,
```
- Replace with:
```ts
import {
  DEFAULT_INVOICE_NOTES,
  DEFAULT_INVOICE_TERMS,
  DEFAULT_ISSUER_NAME,
  toDraft,
  toSaveInput,
```

- Find (lines 149-156):
```ts
  const templates = useIssuerTemplates(issuerId)
  const billing = useBillingDetails(issuerId)
  const billToCompanyId =
    billToKind === 'company'
      ? (values?.bill_to_company_id ?? initialValues.bill_to_company_id)
      : undefined
  const billToBilling = useBillingDetails(billToCompanyId)
```
- Replace with:
```ts
  const billToCompanyId =
    billToKind === 'company'
      ? (values?.bill_to_company_id ?? initialValues.bill_to_company_id)
      : undefined
  const templates = useIssuerTemplates(issuerId, billToCompanyId)
  const billing = useBillingDetails(issuerId)
  const billToBilling = useBillingDetails(billToCompanyId)
```

- Find (lines 203-211):
```ts
  // A style the issuer has no template for is replaced by the issuer's first style.
  useEffect(() => {
    const available = templates.data
    if (!available) return
    const current: unknown = form.getFieldValue('variant')
    if (!available.some((template) => template.variant === current)) {
      form.setFieldValue('variant', available[0]?.variant)
    }
  }, [form, templates.data])
```
- Replace with:
```ts
  // Tracks which bill_to_company_id we last aligned the style/defaults with.
  const appliedBillToRef = useRef<string | undefined>(initialValues.bill_to_company_id)

  // Keep variant aligned with the issuer's templates and any matching company_billed_to_id override.
  useEffect(() => {
    const available = templates.data
    if (!available) return

    const matching = billToCompanyId
      ? available.find((template) => template.company_billed_to_id === billToCompanyId)
      : undefined
    const current = form.getFieldValue('variant') as string | undefined
    const currentValid = current !== undefined && available.some((t) => t.variant === current)
    const billToChanged = appliedBillToRef.current !== billToCompanyId

    let nextVariant = current
    if (!currentValid) {
      nextVariant = matching?.variant ?? available[0]?.variant
      form.setFieldValue('variant', nextVariant)
    } else if (billToChanged) {
      if (matching) {
        nextVariant = matching.variant
        form.setFieldValue('variant', nextVariant)
      } else if (appliedBillToRef.current !== undefined) {
        nextVariant = available[0]?.variant
        form.setFieldValue('variant', nextVariant)
      }
    }

    appliedBillToRef.current = billToCompanyId

    if (invoiceId === null) {
      const selected = available.find((template) => template.variant === nextVariant)
      const usesBilledToTemplate = Boolean(selected?.company_billed_to_id)
      const notes = form.getFieldValue('notes') as string | undefined
      const terms = form.getFieldValue('terms_and_conditions') as string | undefined
      if (usesBilledToTemplate) {
        if (notes === DEFAULT_INVOICE_NOTES) form.setFieldValue('notes', '')
        if (terms === DEFAULT_INVOICE_TERMS) form.setFieldValue('terms_and_conditions', '')
      } else {
        if (notes === '') form.setFieldValue('notes', DEFAULT_INVOICE_NOTES)
        if (terms === '') form.setFieldValue('terms_and_conditions', DEFAULT_INVOICE_TERMS)
      }
    }
  }, [form, templates.data, billToCompanyId, invoiceId])
```

- Find (lines 540-546):
```tsx
              <Select
                loading={templates.isLoading}
                options={(templates.data ?? []).map((template) => ({
                  value: template.variant,
                  label: variantLabel(template.variant),
                }))}
              />
```
- Replace with:
```tsx
              <Select
                loading={templates.isLoading}
                options={(templates.data ?? []).map((template) => ({
                  value: template.variant,
                  label: variantLabel(template.variant),
                }))}
                onChange={(variantValue: string) => {
                  if (invoiceId !== null) return
                  const selected = (templates.data ?? []).find((t) => t.variant === variantValue)
                  const notes = form.getFieldValue('notes') as string | undefined
                  const terms = form.getFieldValue('terms_and_conditions') as string | undefined
                  if (selected?.company_billed_to_id) {
                    if (notes === DEFAULT_INVOICE_NOTES) form.setFieldValue('notes', '')
                    if (terms === DEFAULT_INVOICE_TERMS) {
                      form.setFieldValue('terms_and_conditions', '')
                    }
                  } else {
                    if (notes === '') form.setFieldValue('notes', DEFAULT_INVOICE_NOTES)
                    if (terms === '') form.setFieldValue('terms_and_conditions', DEFAULT_INVOICE_TERMS)
                  }
                }}
              />
```

Edit `src/features/invoices/pages/InvoiceShow.tsx`:

- Find (lines 158-170):
```tsx
                <Descriptions.Item label="Notes">
                  <span style={{ whiteSpace: 'pre-line' }}>
                    {invoice.notes?.trim() ? invoice.notes : DEFAULT_INVOICE_NOTES}
                  </span>
                </Descriptions.Item>
                <Descriptions.Item label="Terms and conditions">
                  <span style={{ whiteSpace: 'pre-line' }}>
                    {invoice.terms_and_conditions?.trim()
                      ? invoice.terms_and_conditions
                      : DEFAULT_INVOICE_TERMS}
                  </span>
                </Descriptions.Item>
```
- Replace with:
```tsx
                <Descriptions.Item label="Notes">
                  <span style={{ whiteSpace: 'pre-line' }}>
                    {invoice.notes?.trim()
                      ? invoice.notes
                      : invoice.invoice_templates?.company_billed_to_id
                        ? 'Template default'
                        : DEFAULT_INVOICE_NOTES}
                  </span>
                </Descriptions.Item>
                <Descriptions.Item label="Terms and conditions">
                  <span style={{ whiteSpace: 'pre-line' }}>
                    {invoice.terms_and_conditions?.trim()
                      ? invoice.terms_and_conditions
                      : invoice.invoice_templates?.company_billed_to_id
                        ? 'Template default'
                        : DEFAULT_INVOICE_TERMS}
                  </span>
                </Descriptions.Item>
```

#### Step 11. Update and add Vitest unit tests

Overwrite `src/features/invoices/api/fetchIssuerTemplates.test.ts` in full:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchIssuerTemplates } from '@/features/invoices/api/fetchIssuerTemplates'

/** A stand-in for `from(...).select(...).eq(...).eq(...).order(...)` that records each call. */
function clientReturning(result: { data: unknown; error: unknown }) {
  const calls: unknown[][] = []
  interface Chain {
    select: (...args: unknown[]) => Chain
    eq: (...args: unknown[]) => Chain
    order: (...args: unknown[]) => Promise<unknown>
  }
  const chain: Chain = {
    select: (...args) => {
      calls.push(['select', ...args])
      return chain
    },
    eq: (...args) => {
      calls.push(['eq', ...args])
      return chain
    },
    order: (...args) => {
      calls.push(['order', ...args])
      return Promise.resolve(result)
    },
  }
  const from = vi.fn(() => chain)
  return { client: { from } as unknown as AppSupabaseClient, from, calls }
}

describe('fetchIssuerTemplates', () => {
  it("asks for the company's approved templates, newest version first", async () => {
    const { client, from, calls } = clientReturning({ data: [], error: null })
    await fetchIssuerTemplates(client, 'co1')
    expect(from).toHaveBeenCalledWith('invoice_templates')
    expect(calls).toEqual([
      ['select', 'id, variant, version, company_billed_to_id'],
      ['eq', 'company_id', 'co1'],
      ['eq', 'draft', false],
      ['order', 'version', { ascending: false }],
    ])
  })

  it('keeps the highest version of each style, in style order, ignoring billed-to rows when no company is billed', async () => {
    const { client } = clientReturning({
      data: [
        { id: 't6', variant: 'classic', version: 1, company_billed_to_id: 'co-mip' },
        { id: 't5', variant: 'modern', version: 3, company_billed_to_id: null },
        { id: 't4', variant: 'classic', version: 2, company_billed_to_id: null },
        { id: 't3', variant: 'modern', version: 2, company_billed_to_id: null },
        { id: 't1', variant: 'classic', version: 1, company_billed_to_id: null },
      ],
      error: null,
    })
    await expect(fetchIssuerTemplates(client, 'co1')).resolves.toEqual([
      { id: 't4', variant: 'classic', version: 2, company_billed_to_id: null },
      { id: 't5', variant: 'modern', version: 3, company_billed_to_id: null },
    ])
  })

  it('overrides matching variants with templates for the billed company while keeping other styles', async () => {
    const { client } = clientReturning({
      data: [
        { id: 't-mip-v2', variant: 'classic', version: 2, company_billed_to_id: 'co-mip' },
        { id: 't-mip-v1', variant: 'classic', version: 1, company_billed_to_id: 'co-mip' },
        { id: 't-other', variant: 'classic', version: 1, company_billed_to_id: 'co-other' },
        { id: 't-modern', variant: 'modern', version: 1, company_billed_to_id: null },
        { id: 't-classic', variant: 'classic', version: 1, company_billed_to_id: null },
      ],
      error: null,
    })
    await expect(fetchIssuerTemplates(client, 'co1', 'co-mip')).resolves.toEqual([
      { id: 't-mip-v2', variant: 'classic', version: 2, company_billed_to_id: 'co-mip' },
      { id: 't-modern', variant: 'modern', version: 1, company_billed_to_id: null },
    ])
  })

  it('throws the database message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchIssuerTemplates(client, 'co1')).rejects.toThrow('permission denied')
  })
})
```

Edit `src/features/invoices/hooks/useIssuerTemplates.test.tsx`:

- Find (lines 20-28):
```ts
  it("loads the company's styles", async () => {
    const templates = [{ id: 't1', variant: 'classic', version: 1 }]
    fetchIssuerTemplates.mockResolvedValue(templates)
    const { result } = renderHook(() => useIssuerTemplates('co1'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual(templates)
    })
    expect(fetchIssuerTemplates).toHaveBeenCalledWith({}, 'co1')
  })
```
- Replace with:
```ts
  it("loads the company's styles for the issuer and optional billed company", async () => {
    const templates = [{ id: 't1', variant: 'classic', version: 1, company_billed_to_id: 'co2' }]
    fetchIssuerTemplates.mockResolvedValue(templates)
    const { result } = renderHook(() => useIssuerTemplates('co1', 'co2'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual(templates)
    })
    expect(fetchIssuerTemplates).toHaveBeenCalledWith({}, 'co1', 'co2')
  })
```

Edit `src/features/invoices/api/fetchInvoice.test.ts`:

- Find (lines 20-25):
```ts
    expect(select).toHaveBeenCalledWith(
      '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant), ' +
        'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
        'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name), ' +
        'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, schedule, description, rate, clients(name)))',
    )
```
- Replace with:
```ts
    expect(select).toHaveBeenCalledWith(
      '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant, company_billed_to_id), ' +
        'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
        'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name), ' +
        'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, schedule, description, rate, clients(name)))',
    )
```

Edit `src/features/invoices/components/InvoiceForm.test.tsx`:

- Find (lines 84-86):
```ts
vi.mock('@/features/invoices/hooks/useIssuerTemplates', () => ({
  useIssuerTemplates: () => ({ data: loaded.templates, isLoading: false }),
}))
```
- Replace with:
```ts
vi.mock('@/features/invoices/hooks/useIssuerTemplates', () => ({
  useIssuerTemplates: (_issuerId: string | undefined, billToCompanyId: string | undefined) => ({
    data:
      billToCompanyId && loaded.billedTemplates?.[billToCompanyId]
        ? loaded.billedTemplates[billToCompanyId]
        : loaded.templates,
    isLoading: false,
  }),
}))
```

- Find (lines 42-55):
```ts
const loaded = vi.hoisted(() => {
  const state: {
    billing: unknown
    maidsBilling: unknown
    templates: unknown
    clientJob: unknown
  } = {
    clientJob: undefined,
    billing: undefined,
    maidsBilling: undefined,
    templates: undefined,
  }
  return state
})
```
- Replace with:
```ts
const loaded = vi.hoisted(() => {
  const state: {
    billing: unknown
    maidsBilling: unknown
    templates: unknown
    billedTemplates: Record<string, unknown> | undefined
    clientJob: unknown
  } = {
    clientJob: undefined,
    billing: undefined,
    maidsBilling: undefined,
    templates: undefined,
    billedTemplates: undefined,
  }
  return state
})
```

- Find (lines 174-177):
```ts
const TEMPLATES = [
  { id: 't-classic', variant: 'classic', version: 1 },
  { id: 't-modern', variant: 'modern', version: 2 },
]
```
- Replace with:
```ts
const TEMPLATES = [
  { id: 't-classic', variant: 'classic', version: 1, company_billed_to_id: null },
  { id: 't-modern', variant: 'modern', version: 2, company_billed_to_id: null },
]

const MAIDS_TEMPLATES = [
  { id: 't-mip', variant: 'classic', version: 1, company_billed_to_id: MAIDS },
  { id: 't-modern', variant: 'modern', version: 2, company_billed_to_id: null },
]
```

- Find (lines 203-216):
```ts
beforeEach(() => {
  loaded.billing = TIDY_BILLING
  loaded.maidsBilling = MAIDS_BILLING
  loaded.templates = TEMPLATES
```
- Replace with:
```ts
beforeEach(() => {
  loaded.billing = TIDY_BILLING
  loaded.maidsBilling = MAIDS_BILLING
  loaded.templates = TEMPLATES
  loaded.billedTemplates = { [MAIDS]: MAIDS_TEMPLATES }
```

- Find (lines 500-509):
```ts
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          billToCompanyId: MAIDS,
          cleaningJobIds: ['j1', 'j2'],
        }),
      )
    })
  })
})
```
- Replace with:
```ts
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          billToCompanyId: MAIDS,
          cleaningJobIds: ['j1', 'j2'],
        }),
      )
    })
  })

  it('auto-selects a matching company_billed_to_id template and clears default notes/terms, then restores on switching back', async () => {
    renderForm()
    // User selects Modern first while on Client.
    await userEvent.click(screen.getByRole('combobox', { name: 'Style' }))
    await userEvent.click(await screen.findByTitle('Modern'))

    // Switching to Company -> Maids in Pink picks its matching company_billed_to_id template.
    await userEvent.click(screen.getByText('Company'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await userEvent.type(screen.getByLabelText('Item 1 description'), 'Weekly clean')
    await userEvent.type(screen.getByLabelText('Item 1 unit price'), '180')
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          billToCompanyId: MAIDS,
          templateId: 't-mip',
          notes: null,
          termsAndConditions: null,
        }),
      )
    })
  })

  it('restores default notes and terms when switching from Maids in Pink back to Client', async () => {
    renderForm()
    await userEvent.click(screen.getByText('Company'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await waitFor(() => {
      expect(screen.getByLabelText('Notes')).toHaveValue('')
    })

    await userEvent.click(screen.getByText('Client'))
    await waitFor(() => {
      expect(screen.getByLabelText('Notes')).toHaveValue(DEFAULT_INVOICE_NOTES)
      expect(screen.getByLabelText('Terms and conditions')).toHaveValue(DEFAULT_INVOICE_TERMS)
    })
  })
})
```

Edit `src/features/invoices/pages/InvoiceShow.test.tsx`:

- Find (lines 145-155):
```ts
  it('shows the terms and conditions stored on the invoice', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, terms_and_conditions: 'Payment within 14 days.' },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Payment within 14 days.')).toBeInTheDocument()
    expect(screen.queryByText('Please make the payment by the due date.')).toBeNull()
  })
```
- Replace with:
```ts
  it('shows the terms and conditions stored on the invoice', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, terms_and_conditions: 'Payment within 14 days.' },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Payment within 14 days.')).toBeInTheDocument()
    expect(screen.queryByText('Please make the payment by the due date.')).toBeNull()
  })

  it('shows Template default when a company_billed_to_id template has null notes or terms', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, invoice_templates: { variant: 'classic', company_billed_to_id: 'co2' } },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getAllByText('Template default')).toHaveLength(2)
    expect(screen.queryByText(/It was great doing business with you!/)).toBeNull()
  })
```

**Gate (Phase 3):**

```bash
pnpm lint
pnpm typecheck
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/
deno test --allow-env --allow-net --allow-read --node-modules-dir=none supabase/functions/render-invoice/
pnpm format:check
```

**Expect:**
- `pnpm lint` exits `0`.
- `pnpm typecheck` exits `0`.
- All vitest files under `src/features/invoices/` pass without needing `.env.local`.
- All Deno tests in `supabase/functions/render-invoice/` pass.
- `pnpm format:check` passes on all modified files.

---

### Phase 4: Playwright E2E coverage (`T3C-F87`)

#### Step 12. Add `e2e/invoices.spec.ts` covering client billing and company-to-company (`Maids in Pink`) billing

Create `e2e/invoices.spec.ts` in full:

```ts
import { test, expect, type Page } from '@playwright/test'
import { AUTH } from './constants'

test.use({ storageState: AUTH.admin })

async function pickClient(page: Page, name: string) {
  const combobox = page.getByRole('combobox', { name: 'Client' })
  await combobox.click()
  await combobox.fill(name)
  await page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
    .getByText(name, { exact: true })
    .click()
}

async function pickBilledCompany(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Company' }).click()
  await page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
    .getByText(name, { exact: true })
    .click()
}

test('an Admin previews client and Maids in Pink templates, saves a Maids in Pink draft, and voids it', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const description = `E2E Template Check ${Date.now()}`

  await page.goto('/invoices/create')
  await expect(page.locator('.ant-select-selection-item', { hasText: 'The Tidy Team' })).toBeVisible()

  // 1. Client billing uses the default Tidy Team client template (TTC - Invoice look).
  await pickClient(page, 'Sam Newbie')
  await page.getByLabel('Item 1 description').fill(description)
  await page.getByLabel('Item 1 unit price').fill('150')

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

  await page.getByRole('button', { name: 'Void' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Void invoice' }).click()
  await expect(page.getByText('Void', { exact: true })).toBeVisible()
})
```

**Gate (Phase 4):**

```bash
pnpm format:check
pnpm exec playwright test e2e/invoices.spec.ts
```

**Expect:**
- `pnpm format:check` passes on `e2e/invoices.spec.ts`.
- `e2e/invoices.spec.ts` passes (`1 passed` plus setup).

---

### Phase 5: Architecture docs and full test suite

#### Step 13. Update `docs/architecture/0018-Invoice-Templates.md` and `docs/architecture/0022-Invoices.md`

Edit `docs/architecture/0018-Invoice-Templates.md`:

- Find (lines 3-5):
```markdown
- Ticket: T3C-B30, changed by T3C-B73 (variants, sections and the render function) and T3C-B82/F83 (company icons and missing-logo check)
- Plan: `.claude/plans/T3C-B30-Invoice-Templates-Table.md`, `.claude/plans/T3C-B73-Invoices-Backend.md`, `.claude/plans/T3C-B82-F83-Company-Icon.md`
- Date: 2026-12-04, updated 2026-12-18
```
- Replace with:
```markdown
- Ticket: T3C-B30, changed by T3C-B73 (variants, sections and the render function), T3C-B82/F83 (company icons and missing-logo check), and T3C-B85/S86/F87 (billed-to templates and redesigned defaults)
- Plan: `.claude/plans/T3C-B30-Invoice-Templates-Table.md`, `.claude/plans/T3C-B73-Invoices-Backend.md`, `.claude/plans/T3C-B82-F83-Company-Icon.md`, `.claude/plans/T3C-B85-S86-F87-Billed-To-Templates.md`
- Date: 2026-12-04, updated 2026-12-18
```

- Find (lines 23-25):
```markdown
- **A template has a style, its `variant`** (`classic`, `modern`, `two-tone`, `bold-header`; any non-blank text is allowed, default `classic`). A company has one row per version of each variant (`version`, unique with `company_id` and `variant`), and a row is a `draft` (default true) until it is approved. The code that picks a template for an invoice uses the highest `version` with `draft = false` of the variant the user chose; an invoice keeps the row it used. `locked` (default false) is set by `issue_invoice` once an invoice is sent with the row, so it is final. Assets are shared by all variants and versions of a company: one asset folder per company.
- **Lock rules, enforced by the database for every role:** a draft cannot be locked (check constraint `invoice_templates_locked_not_draft`), and a locked row cannot be updated, unlocked or deleted (trigger `invoice_templates_block_locked`, SQLSTATE `23001`). To change a locked template, add a new version.
- **The current template** of a company and variant is its latest non-draft version, locked or not: the row with the highest `version` where `draft = false`. New invoices use it. A draft is never used for an invoice. As a query: `select * from invoice_templates where company_id = $1 and variant = $2 and not draft order by version desc limit 1`. The styles a company offers are its variants that have such a row.
```
- Replace with:
```markdown
- **A template has a style, its `variant`, and an optional `company_billed_to_id`** (`classic`, `modern`, `two-tone`, `bold-header`; any non-blank text is allowed, default `classic`; `company_billed_to_id` is nullable and cannot equal `company_id`). A company has one row per `(company_id, company_billed_to_id, variant, version)` (`UNIQUE NULLS NOT DISTINCT`), and a row is a `draft` (default true) until it is approved. When `bill_to_company_id` is set and a non-draft template exists with `company_billed_to_id = bill_to_company_id`, both the Style picker and `render-invoice` prefer it over the `company_billed_to_id is null` default for that variant; an invoice keeps the row it used. `locked` (default false) is set by `issue_invoice` once an invoice is sent with the row, so it is final. Assets are shared by all variants and versions of a company: one asset folder per company.
- **Lock rules, enforced by the database for every role:** a draft cannot be locked (check constraint `invoice_templates_locked_not_draft`), and a locked row cannot be updated, unlocked or deleted (trigger `invoice_templates_block_locked`, SQLSTATE `23001`). To change a locked template, add a new version.
- **The current template** of a company, optional billed company, and variant is its latest non-draft version, locked or not: the row with `company_billed_to_id = $2` (if any), else `company_billed_to_id is null`, with the highest `version` where `draft = false`. A draft is never used for an invoice.
```

- Find (line 51):
```markdown
| `{{#lines}} … {{/lines}}`                                            | repeats for each invoice line, with `{{description}}`, `{{quantity}}`, `{{unit_price}}`, `{{amount}}` |
```
- Replace with:
```markdown
| `{{#lines}} … {{/lines}}`                                            | repeats for each invoice line, with `{{position}}`, `{{description}}`, `{{quantity}}`, `{{unit_price}}`, `{{amount}}` |
```

- Find (line 77):
```markdown
- The local pages are `supabase/seeds/invoice_templates/*.html`. The other companies' pages are copied into `21_invoice_templates.sql`; The Tidy Team's four styles (`tidy-team-<variant>.html`) are copied into `24_invoice_template_styles.sql`, and the Deno test `supabase/functions/render-invoice/templates.test.ts` fails when any copy in seed 21 or seed 24 differs from its file (T3C-F79, T3C-F83).
```
- Replace with:
```markdown
- The local pages are `supabase/seeds/invoice_templates/*.html`. The other companies' pages are copied into `21_invoice_templates.sql`; The Tidy Team's four general styles (`tidy-team-<variant>.html`, with `classic` matching `TTC - Invoice.pdf`) and its Maids in Pink billed-to template (`tidy-team-to-maids-in-pink.html`) are copied into `24_invoice_template_styles.sql`, and the Deno test `supabase/functions/render-invoice/templates.test.ts` fails when any copy in seed 21 or seed 24 differs from its file (T3C-F79, T3C-F83, T3C-S86).
```

Edit `docs/architecture/0022-Invoices.md`:

- Find (line 29):
```markdown
A template's style is `invoice_templates.variant` ([0018](0018-Invoice-Templates.md)). The edge function `render-invoice` fills a template for the live preview (`{ draft }`, priced by `price_invoice_lines`) and for a saved invoice (`{ invoice_id }`, as issued) and returns `{ html }`. The browser shows the HTML in a sandboxed iframe and prints it ("Save as PDF"); no PDF is made on a server.
```
- Replace with:
```markdown
A template's style is `invoice_templates.variant` with an optional `company_billed_to_id` override ([0018](0018-Invoice-Templates.md)); `invoices_check_links` ensures a template with `company_billed_to_id` set can only be saved on an invoice billed to that company, and the form auto-selects the matching template when that company is chosen. The edge function `render-invoice` fills a template for the live preview (`{ draft }`, priced by `price_invoice_lines`) and for a saved invoice (`{ invoice_id }`, as issued) and returns `{ html }`. The browser shows the HTML in a sandboxed iframe and prints it ("Save as PDF"); no PDF is made on a server.
```

**Gate (Full Suite):**

```bash
pnpm exec prettier --write docs/architecture/0018-Invoice-Templates.md docs/architecture/0022-Invoices.md
pnpm format:check
pnpm test:all
```

**Expect:**
- `pnpm format:check` passes.
- `pnpm test:all` (lint, typecheck, vitest, pgTAP, Deno fn tests, Playwright e2e) passes with exit code `0`.

## Rollback

- **Database:** Revert migration `0082_invoice_templates_billed_to.sql` by dropping `invoices_check_links` back to `0079`'s body, dropping `invoice_templates_company_billed_to_id_idx` and `invoice_templates_company_billed_to_variant_version_key`, dropping `company_billed_to_id`, and restoring `unique (company_id, variant, version)`. Re-run `pnpm exec supabase db reset --yes && pnpm db:types` locally.
- **Code & seeds:** `git revert` the commits in reverse order.

## Conventional commits

- **Branch:** `feat/T3C-B85-S86-F87-Billed-To-Templates`
- **PR title:** `feat(invoices): add company_billed_to_id template matching and defaults`

1. `feat(db): add company_billed_to_id to invoice_templates`
   - Stage: `supabase/migrations/0082_invoice_templates_billed_to.sql`, `supabase/seeds/21_invoice_templates.sql`, `supabase/seeds/23_invoices.sql`, `supabase/seeds/24_invoice_template_styles.sql`, `src/types/database.types.ts`
   - Footer: `Refs: T3C-B85`
2. `test(db): verify company_billed_to_id constraints and link checks`
   - Stage: `supabase/tests/database/invoice_templates.test.sql`
   - Footer: `Refs: T3C-B85`
3. `feat(db): redesign default and Maids in Pink invoice templates`
   - Stage: `supabase/functions/render-invoice/view.ts`, `supabase/seeds/invoice_templates/tidy-team-classic.html`, `supabase/seeds/invoice_templates/tidy-team-to-maids-in-pink.html`, `supabase/seeds/24_invoice_template_styles.sql`
   - Footer: `Refs: T3C-S86`
4. `test(db): verify redesigned and Maids in Pink invoice templates`
   - Stage: `supabase/functions/render-invoice/view.test.ts`, `supabase/functions/render-invoice/templates.test.ts`, `supabase/tests/database/invoice_templates_seed.test.sql`
   - Footer: `Refs: T3C-S86`
5. `feat(functions): resolve company_billed_to_id templates in render-invoice`
   - Stage: `supabase/functions/render-invoice/index.ts`
   - Footer: `Refs: T3C-F87`
6. `test(functions): cover company_billed_to_id resolution in render-invoice`
   - Stage: `supabase/functions/render-invoice/index.test.ts`
   - Footer: `Refs: T3C-F87`
7. `feat(web): use matching company_billed_to_id template in invoice form`
   - Stage: `src/features/invoices/api/fetchIssuerTemplates.ts`, `src/features/invoices/utils/invoiceKeys.ts`, `src/features/invoices/hooks/useIssuerTemplates.ts`, `src/features/invoices/api/fetchInvoice.ts`, `src/features/invoices/components/InvoiceForm.tsx`, `src/features/invoices/pages/InvoiceShow.tsx`
   - Footer: `Refs: T3C-F87`
8. `test(web): cover company_billed_to_id template selection and defaults`
   - Stage: `src/features/invoices/api/fetchIssuerTemplates.test.ts`, `src/features/invoices/hooks/useIssuerTemplates.test.tsx`, `src/features/invoices/api/fetchInvoice.test.ts`, `src/features/invoices/components/InvoiceForm.test.tsx`, `src/features/invoices/pages/InvoiceShow.test.tsx`
   - Footer: `Refs: T3C-F87`
9. `test(e2e): cover client and company-to-company invoice templates`
   - Stage: `e2e/invoices.spec.ts`
   - Footer: `Refs: T3C-B85, T3C-S86, T3C-F87`
10. `docs(db): document company_billed_to_id and redesigned templates`
    - Stage: `docs/architecture/0018-Invoice-Templates.md`, `docs/architecture/0022-Invoices.md`
    - Footer: `Refs: T3C-B85, T3C-S86, T3C-F87`
