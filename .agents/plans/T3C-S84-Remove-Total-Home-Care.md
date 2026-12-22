# T3C-S84 Remove Total Home Care from the local seed data

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every edit below is given as an exact find and replace: copy it byte for byte. The code in this plan has not been run yet; the gates are its first run.

## User story

| Story ID | Feature | Sub-Feature            | Priority | Status      | Pre-requisites | Story Points |
| -------- | ------- | ---------------------- | -------- | ----------- | -------------- | ------------ |
| T3C-S84  | Seeds   | Remove Total Home Care | Low      | Not Started | None           | 2            |

As operations, I want the Total Home Care company and everything linked to it removed from the local seed data, so that dev and demo environments show only the companies we actually work with.

### Acceptance criteria (QA)

1. After `pnpm db:reset`, the Companies list has no "Total Home Care" row.
2. After `pnpm db:reset`, no seeded client, company cleaner, billing detail, invoice, invoice template or cleaning job refers to Total Home Care.
3. Total Home Care no longer appears in company pickers or filters (Cleaning Job, Invoice, Cleaners and Clients screens).
4. `pnpm db:reset` completes with no foreign-key or seed errors.
5. Records shared with other companies keep their other links.
6. `pnpm test:all` passes (pgTAP, Vitest and Deno tests no longer use Total Home Care).

## Why

Total Home Care (`b0000000-0000-0000-0000-000000000002`) is no longer a company operations works with, so keeping it in `supabase/seeds/` clutters company pickers, filters, demo jobs and demo invoices in local development and demos. Removing it touches 12 SQL seed files, 1 HTML template file, 8 pgTAP seed tests, 3 Deno edge-function test files, 15 Vitest test files and `docs/architecture/0006-Local-Seed-Data.md`. No migration or production/UAT data is touched.

## Facts (verified 2026-12-18)

1. Branch `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-F81-Invoices`, HEAD `89cc503`. The invoice seeds (`21_invoice_templates.sql`, `22_company_billing_details.sql`, `23_invoices.sql`, `24_invoice_template_styles.sql`), `supabase/functions/render-invoice/` and `src/features/invoices/` exist on this branch (not yet merged to `main` at `1fde931`).
2. `supabase/seeds/02_companies.sql:10-14` seeds four companies:
   - `b0000000-0000-0000-0000-000000000001` `The Tidy Team` (`red`, `works_for_company_id = null`)
   - `b0000000-0000-0000-0000-000000000002` `Total Home Care` (`cyan`, works for `...0001`)
   - `b0000000-0000-0000-0000-000000000003` `Maids in Pink` (`magenta`, works for `...0001`)
   - `b0000000-0000-0000-0000-000000000004` `Diamond MIP` (`blue`, works for `...0001`)
3. `supabase/seeds/08_clients.sql:19` seeds one client for Total Home Care: `e1000000-0000-0000-0000-000000000023` (`Parker Thornbury`), out of 12 clients total (2 roster + 10 demo). `Maids in Pink` owns client `e1000000-0000-0000-0000-000000000007` (`Wren Whitcombe`, line 17).
4. `supabase/seeds/09_contacts.sql:33-34` seeds one contact for Parker Thornbury (`e0000000-0000-0000-0000-000000000109`), out of 17 `e0000000%` contacts. Two other contacts (`...0004` Lee Chen and `...0103` Drew Stanhope) already cover the `phone + Messenger` combination.
5. `supabase/seeds/11_company_cleaners.sql:21` joins `public.companies co on co.name in ('Total Home Care', 'The Tidy Team')` for all 10 roster cleaners.
6. `supabase/seeds/12_properties.sql` (36 properties) has three properties for client `e1000000-0000-0000-0000-000000000023`: `e2000000-0000-0000-0000-000000000024` (line 20), `e2000000-0000-0000-0000-000000000096` (line 26) and `e2000000-0000-0000-0000-000000000269` (line 38).
7. `supabase/seeds/13_cleaning_jobs.sql` (48 jobs: 42 `Done`, 14 with `pets`) has four jobs for Parker Thornbury, all `Done`, two with `pets`:
   - `e3000000-0000-0000-0000-000000000025` (line 24, `Done`, pets `'Two small dogs, do not let them out front'`)
   - `e3000000-0000-0000-0000-000000000116` (line 33, `Done`, pets `'Rabbit in an indoor pen'`)
   - `e3000000-0000-0000-0000-000000000220` (line 40, `Done`, no pets)
   - `e3000000-0000-0000-0000-000000000351` (line 50, `Done`, no pets)
   Wren Whitcombe (`e1000000-0000-0000-0000-000000000007`, Maids in Pink) has two `Done` jobs: `e3000000-0000-0000-0000-000000000007` (line 21, `2026-11-03 09:00`) and `e3000000-0000-0000-0000-000000000193` (line 38, `2026-09-25 09:00`).
8. Dependent job seed rows for those four Parker Thornbury jobs:
   - `supabase/seeds/14_cleaning_job_assignments.sql` (79 rows): 8 rows across lines 12-13 (`...0025`), 30-31 (`...0116`), 41-42 (`...0220`) and 58-59 (`...0351`).
   - `supabase/seeds/15_cleaning_job_cleaning_types.sql` (48 rows): 4 rows — `...0025` `Deep` (line 15), `...0116` `Regular` (line 24), `...0220` `Regular` (line 31), `...0351` `Deep` (line 41).
   - `supabase/seeds/16_cleaning_feedbacks.sql` (12 rows): 1 row — `e4000000-0000-0000-0000-000000000351` on job `...0351` (line 12).
   - `supabase/seeds/17_cleaning_job_areas.sql` derives areas dynamically from `cleaning_job_cleaning_types` (7 areas per `Deep`, 4 per `Regular`, plus 2 explicit basement rows on `...0388` and `...0395`); removing two `Deep` and two `Regular` jobs drops `2 * 7 + 2 * 4 = 22` area rows (`217 -> 195`).
   - `supabase/seeds/18_cleaning_job_items.sql` and `supabase/seeds/19_preferred_cleaners.sql` have no rows for Parker Thornbury or his jobs.
9. `supabase/seeds/invoice_templates/total-home-care.html` and `supabase/seeds/21_invoice_templates.sql:289-522` hold Total Home Care's invented HTML template. `supabase/seeds/22_company_billing_details.sql:18-19,42-43` sets Total Home Care's billing and contact details.
10. `supabase/seeds/23_invoices.sql:21-22,37,48-62` seeds Sent invoice `f1000000-0000-0000-0000-000000000002` (`TT-20261115-01`), billed to `b0000000-0000-0000-0000-000000000002` (Total Home Care), with line quantity `4.00` × `85.00` (`subtotal = 340.00`, `gst_amount = 34.00`) and links to Parker Thornbury's four Done jobs. `supabase/tests/database/invoices_seed.test.sql` asserts 4 invoices issued by The Tidy Team, all 4 statuses covered, 1 subcontractor-billed invoice, and valid line/GST sums.
11. Eight pgTAP tests assert the old seed counts or company list: `seed.test.sql`, `companies_works_for_seed.test.sql`, `color_motifs.test.sql`, `seed_contacts.test.sql`, `seed_cleaning_jobs.test.sql`, `seed_cleaning_job_areas_items.test.sql`, `invoice_templates_seed.test.sql` and `company_billing_details_seed.test.sql`.
12. No migration in `supabase/migrations/`, no production source file in `src/` (outside `*.test.ts` / `*.test.tsx`), and no Playwright spec in `e2e/` references Total Home Care, `b0000000-0000-0000-0000-000000000002` or Parker Thornbury.
13. Three Deno test files (`supabase/functions/render-invoice/index.test.ts`, `templates.test.ts`, `view.test.ts`) and 15 Vitest test files under `src/` use `'Total Home Care'`, `'Parker Thornbury'` or `'b0000000-0000-0000-0000-000000000002'` as sample fixture data.

## Decisions already made (do not reopen)

- **Base branch:** create `feat/T3C-S84-Remove-Total-Home-Care` from `main` once the invoices PR (`feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-F81-Invoices`) merges, or from `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-F81-Invoices` (`89cc503` or later) if implemented before that merge.
- **Delete Total Home Care and Parker Thornbury completely:** remove `Total Home Care` (`b0000000-0000-0000-0000-000000000002`), its template file `supabase/seeds/invoice_templates/total-home-care.html`, its row in `21_invoice_templates.sql` and `22_company_billing_details.sql`, its client `Parker Thornbury` (`e1000000-0000-0000-0000-000000000023`), Parker's contact (`...0109`), Parker's 3 properties (`...0024`, `...0096`, `...0269`), Parker's 4 Done cleaning jobs (`...0025`, `...0116`, `...0220`, `...0351`), their 8 cleaner assignments, their 4 cleaning-type links and their 1 feedback (`...0351`).
- **Re-bill Sent demo invoice `TT-20261115-01` to Maids in Pink:** in `23_invoices.sql`, `f1000000-0000-0000-0000-000000000002` bills `b0000000-0000-0000-0000-000000000003` (Maids in Pink), covers Wren Whitcombe's 2 Done jobs (`e3000000-0000-0000-0000-000000000007` and `e3000000-0000-0000-0000-000000000193`), and adjusts its single line from quantity `4.00` to `2.00` at `85.00` (`subtotal = 170.00`, `gst_amount = 17.00`), preserving all four invoice statuses and a subcontractor-billed invoice in the seed (`invoices_seed.test.sql` stays green unchanged).
- **Keep only The Tidy Team in `11_company_cleaners.sql`:** drop `'Total Home Care'` so seeded cleaners link to `'The Tidy Team'` only.
- **Replace Total Home Care / Parker Thornbury fixtures in tests with Maids in Pink / Wren Whitcombe:** swap `'Total Home Care'` (cyan, `...0002`) for `'Maids in Pink'` (magenta, `...0003`) and `'Parker Thornbury'` for `'Wren Whitcombe'` across Deno and Vitest tests so a repo-wide search outside historical `.claude/` files finds zero references.
- **No migration:** seeds are local-only (`supabase/seeds/`). No schema or RPC changes, so `src/types/database.types.ts` does not change.

## Out of scope

- Removing or modifying data in UAT or production databases (seeds never run against hosted projects).
- Database migrations, application UI code, edge function runtime code, or Playwright e2e specs.
- Editing historical plan or PR files in `.claude/plans/` or `.claude/pr/`.
- Adding new billing/address placeholder data to Maids in Pink or Diamond MIP in `22_company_billing_details.sql`.

## Steps

### Phase 1: database seeds and pgTAP tests

#### Step 0. Branch and baseline

If `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-F81-Invoices` has already merged into `main`, run `git checkout main && git pull` before creating the branch; otherwise branch directly from `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-F81-Invoices`:

```bash
test -f supabase/seeds/23_invoices.sql && echo "invoices seed present"
git checkout -b feat/T3C-S84-Remove-Total-Home-Care
grep -c "Total Home Care" supabase/seeds/02_companies.sql
```

**Expect:** `invoices seed present`; new branch `feat/T3C-S84-Remove-Total-Home-Care` checked out; `1`. **Otherwise stop and report.** Make sure Docker and the local Supabase stack are running (`pnpm db:start`).

#### Step 1. Remove Total Home Care from company, roster, billing, template and invoice seeds

Delete `supabase/seeds/invoice_templates/total-home-care.html`:

```bash
rm supabase/seeds/invoice_templates/total-home-care.html
```

Edit `supabase/seeds/02_companies.sql` — replace:

```sql
-- Every company except The Tidy Team works for The Tidy Team (T3C-B59). One statement, so the
-- foreign key to row 1 is checked once all four rows exist.
insert into public.companies (id, name, color_motif, works_for_company_id) values
  ('b0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'red', null),
  ('b0000000-0000-0000-0000-000000000002', 'Total Home Care', 'cyan', 'b0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000003', 'Maids in Pink', 'magenta', 'b0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000004', 'Diamond MIP', 'blue', 'b0000000-0000-0000-0000-000000000001')
```

with:

```sql
-- Every company except The Tidy Team works for The Tidy Team (T3C-B59). One statement, so the
-- foreign key to row 1 is checked once all three rows exist.
insert into public.companies (id, name, color_motif, works_for_company_id) values
  ('b0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'red', null),
  ('b0000000-0000-0000-0000-000000000003', 'Maids in Pink', 'magenta', 'b0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000004', 'Diamond MIP', 'blue', 'b0000000-0000-0000-0000-000000000001')
```

Edit `supabase/seeds/08_clients.sql` — replace:

```sql
-- Local development seed: clients. NEVER run against a hosted project. Needs 02_companies.sql.
-- The local database has 12 clients: two client scenarios for local testing and the ten clients
-- of the demo cleaning jobs.
```

with:

```sql
-- Local development seed: clients. NEVER run against a hosted project. Needs 02_companies.sql.
-- The local database has 11 clients: two client scenarios for local testing and the nine clients
-- of the demo cleaning jobs.
```

and in the same file (`supabase/seeds/08_clients.sql`), replace:

```sql
  ('e1000000-0000-0000-0000-000000000018', 'The Tidy Team', 'Marlow Fenwick'),
  ('e1000000-0000-0000-0000-000000000023', 'Total Home Care', 'Parker Thornbury'),
  ('e1000000-0000-0000-0000-000000000043', 'Diamond MIP', 'Quinn Carver'),
```

with:

```sql
  ('e1000000-0000-0000-0000-000000000018', 'The Tidy Team', 'Marlow Fenwick'),
  ('e1000000-0000-0000-0000-000000000043', 'Diamond MIP', 'Quinn Carver'),
```

Edit `supabase/seeds/09_contacts.sql` — replace:

```sql
  -- phone + WhatsApp, other number
  ('e0000000-0000-0000-0000-000000000108', 'e1000000-0000-0000-0000-000000000018', 'Marlow', 'Fenwick', '+1 780 555 0108', '+1 780 555 0188', null),
  -- phone + Messenger
  ('e0000000-0000-0000-0000-000000000109', 'e1000000-0000-0000-0000-000000000023', 'Parker', 'Thornbury', '+1 587 555 0109', null, 'https://m.me/parker.thornbury'),
  -- phone + WhatsApp same number + Messenger
```

with:

```sql
  -- phone + WhatsApp, other number
  ('e0000000-0000-0000-0000-000000000108', 'e1000000-0000-0000-0000-000000000018', 'Marlow', 'Fenwick', '+1 780 555 0108', '+1 780 555 0188', null),
  -- phone + WhatsApp same number + Messenger
```

Edit `supabase/seeds/11_company_cleaners.sql` — replace:

```sql
-- Company links for the roster above: each cleaner works for Total Home Care and The Tidy Team.
-- Runs after 10_cleaners.sql, so it looks the cleaners up by full name. Safe to run more than once.
insert into public.company_cleaners (cleaner_id, company_id)
select c.id, co.id
from (values
  ('Aimee', 'Calloway'),
  ('Jen', 'Ashdown'),
  ('Joy', 'Lindqvist'),
  ('Leigha', 'Fairweather'),
  ('Lynn', 'Orchard'),
  ('Nilda', 'Sorrento'),
  ('Nosh', 'Maddox'),
  ('Ruth', 'Penhallow'),
  ('Samira', 'Hollis'),
  ('Sheng', 'Whitlock')
) as v(first_name, last_name)
join public.cleaners c on c.first_name = v.first_name and c.last_name = v.last_name
join public.companies co on co.name in ('Total Home Care', 'The Tidy Team')
on conflict (cleaner_id, company_id) do nothing;
```

with:

```sql
-- Company links for the roster above: each cleaner works for The Tidy Team.
-- Runs after 10_cleaners.sql, so it looks the cleaners up by full name. Safe to run more than once.
insert into public.company_cleaners (cleaner_id, company_id)
select c.id, co.id
from (values
  ('Aimee', 'Calloway'),
  ('Jen', 'Ashdown'),
  ('Joy', 'Lindqvist'),
  ('Leigha', 'Fairweather'),
  ('Lynn', 'Orchard'),
  ('Nilda', 'Sorrento'),
  ('Nosh', 'Maddox'),
  ('Ruth', 'Penhallow'),
  ('Samira', 'Hollis'),
  ('Sheng', 'Whitlock')
) as v(first_name, last_name)
join public.cleaners c on c.first_name = v.first_name and c.last_name = v.last_name
join public.companies co on co.name = 'The Tidy Team'
on conflict (cleaner_id, company_id) do nothing;
```

Edit `supabase/seeds/21_invoice_templates.sql` — replace:

```sql
-- The Total Home Care, Maids in Pink and Diamond MIP pages are invented for local development (not Finance-approved).
```

with:

```sql
-- The Maids in Pink and Diamond MIP pages are invented for local development (not Finance-approved).
```

and in the same file (`supabase/seeds/21_invoice_templates.sql`), replace:

```sql
      <footer class="thanks">
        <p>Thank you for choosing {{company_name}}.</p>
      </footer>
    </main>
  </body>
</html>
$html$),
  ('Total Home Care', $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{{invoice_title}}</title>
    <style>
      /* Total Home Care invoice (invented for local development, not Finance-approved).
         Design: a cyan side rail and card blocks, system sans type, no assets. Motif colour: cyan. */

      :root {
        --cyan-700: #0e7490;
        --cyan-100: #cffafe;
        --cyan-50: #ecfeff;
        --ink: #0f2a33;
        --muted: #4b6670;
        --line: #bfe3ec;
        --font-sans: system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        padding: 24px 12px;
        background: #e6f4f8;
        color: var(--ink);
        font-family: var(--font-sans);
        font-size: 15px;
        line-height: 1.5;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      .invoice {
        max-width: 640px;
        margin: 0 auto;
        background: #fff;
        border-left: 14px solid var(--cyan-700);
        border-radius: 6px;
        padding: 28px 28px 32px;
      }

      p {
        margin: 0;
      }

      .top {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
      }

      .company {
        font-size: 20px;
        font-weight: 800;
        color: var(--cyan-700);
        letter-spacing: 0.01em;
      }

      .title {
        text-align: right;
      }

      .title h1 {
        margin: 0;
        font-size: 16px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
      }

      .title p {
        color: var(--muted);
      }

      .card {
        margin-top: 20px;
        padding: 16px 18px;
        background: var(--cyan-50);
        border: 1px solid var(--line);
        border-radius: 8px;
      }

      .card .label {
        margin-bottom: 4px;
        color: var(--cyan-700);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .card .client {
        font-size: 17px;
        font-weight: 700;
      }

      .card p + p {
        margin-top: 4px;
        color: var(--muted);
      }

      /* Multi-line text, one "name: price" per line. Line breaks are kept. */
      .services {
        margin-top: 20px;
        padding: 14px 18px;
        border: 1px solid var(--line);
        border-radius: 8px;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }

      .services .label {
        margin-bottom: 6px;
        color: var(--cyan-700);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .sums {
        margin-top: 20px;
        display: grid;
        grid-template-columns: 1fr auto;
        row-gap: 6px;
        column-gap: 16px;
        font-variant-numeric: tabular-nums;
      }

      .sums .due {
        margin-top: 8px;
        padding-top: 10px;
        border-top: 2px solid var(--cyan-700);
        color: var(--cyan-700);
        font-size: 19px;
        font-weight: 800;
      }

      .sums .amount {
        text-align: right;
        white-space: nowrap;
      }

      .pay {
        margin-top: 24px;
        padding: 14px 18px;
        background: var(--cyan-700);
        color: #fff;
        border-radius: 8px;
        overflow-wrap: anywhere;
      }

      .pay a {
        color: #fff;
        font-weight: 700;
      }

      .thanks {
        margin-top: 24px;
        color: var(--muted);
        font-size: 14px;
      }

      @media (max-width: 480px) {
        body {
          padding: 0;
        }

        .invoice {
          border-radius: 0;
        }
      }

      @media print {
        @page {
          size: Letter;
          margin: 0.5in;
        }

        body {
          padding: 0;
          background: #fff;
        }
      }
    </style>
  </head>
  <body>
    <main class="invoice">
      <header class="top">
        <p class="company">{{company_name}}</p>
        <div class="title">
          <h1>Invoice # {{invoice_number}}</h1>
          <p>Date: {{date_today}}</p>
        </div>
      </header>

      <section class="card">
        <p class="label">Bill to</p>
        <p class="client">{{client_full_name}}</p>
        <p>{{property_address}}</p>
        <p>Service date: {{service_date}}</p>
      </section>

      <section class="services" aria-label="Services">
        <p class="label">Services</p>
        {{line_items}}
      </section>

      <section class="sums">
        <p>Subtotal</p>
        <p class="amount">{{subtotal}}</p>
        <p>GST ({{gst_percent}}%)</p>
        <p class="amount">{{gst_amount}}</p>
        <p class="due">Total due (CAD)</p>
        <p class="amount due">{{total_due}}</p>
      </section>

      <section class="pay">
        <p>Please send payment to <a href="mailto:{{invoice_email}}">{{invoice_email}}</a></p>
      </section>

      <footer class="thanks">
        <p>Thank you for looking after your home with {{company_name}}.</p>
      </footer>
    </main>
  </body>
</html>
$html$),
  ('Maids in Pink', $html$<!doctype html>
```

with:

```sql
      <footer class="thanks">
        <p>Thank you for choosing {{company_name}}.</p>
      </footer>
    </main>
  </body>
</html>
$html$),
  ('Maids in Pink', $html$<!doctype html>
```

Edit `supabase/seeds/22_company_billing_details.sql` — replace:

```sql
-- The four companies cover the optional paths: The Tidy Team is fully filled, Total Home Care has an address
-- and email, Maids in Pink has contact methods only, and Diamond MIP has none of them.
insert into public.company_billing_details (
  company_id, invoice_email, gst_percent,
  address_line_1, address_line_2, city, province_state, postal_code, country_code
) values
  ('b0000000-0000-0000-0000-000000000001', 'accounts@tidyteam.example', 10,
   '100 Sample Avenue NW', 'Suite 200', 'Edmonton', 'AB', 'T5J 0A1', 'CA'),
  ('b0000000-0000-0000-0000-000000000002', 'accounts@totalhomecare.example', 10,
   '25 Example Street', null, 'Calgary', 'AB', 'T2P 0B2', 'CA'),
  ('b0000000-0000-0000-0000-000000000003', 'accounts@maidsinpink.example', 10,
   null, null, null, null, null, null),
  ('b0000000-0000-0000-0000-000000000004', 'accounts@diamondmip.example', 10,
   null, null, null, null, null, null)
```

with:

```sql
-- The three companies cover the optional paths: The Tidy Team is fully filled, Maids in Pink has contact
-- methods only, and Diamond MIP has none of them.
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
```

and in the same file (`supabase/seeds/22_company_billing_details.sql`), replace:

```sql
from (values
  ('b0000000-0000-0000-0000-000000000001'::uuid, 'hello@tidyteam.example'::text,
   '+1 780 555 0201'::text, 'https://m.me/tidyteam-demo'::text, '+17805550201'::text),
  ('b0000000-0000-0000-0000-000000000002'::uuid, 'hello@totalhomecare.example'::text,
   '+1 403 555 0202'::text, null::text, null::text),
  ('b0000000-0000-0000-0000-000000000003'::uuid, null::text,
   '+1 780 555 0203'::text, 'https://m.me/maidsinpink-demo'::text, '+17805550203'::text),
  ('b0000000-0000-0000-0000-000000000004'::uuid, null::text,
   null::text, null::text, null::text)
) as v(id, email, contact_no, messenger_link, whatsapp)
```

with:

```sql
from (values
  ('b0000000-0000-0000-0000-000000000001'::uuid, 'hello@tidyteam.example'::text,
   '+1 780 555 0201'::text, 'https://m.me/tidyteam-demo'::text, '+17805550201'::text),
  ('b0000000-0000-0000-0000-000000000003'::uuid, null::text,
   '+1 780 555 0203'::text, 'https://m.me/maidsinpink-demo'::text, '+17805550203'::text),
  ('b0000000-0000-0000-0000-000000000004'::uuid, null::text,
   null::text, null::text, null::text)
) as v(id, email, contact_no, messenger_link, whatsapp)
```

Edit `supabase/seeds/23_invoices.sql` — replace:

```sql
  ('f1000000-0000-0000-0000-000000000001', 'TT-20261201-01', '2026-12-01', '2026-12-15', null,
   'd0000000-0000-0000-0000-000000000001', null, 240.00, 24.00),
  ('f1000000-0000-0000-0000-000000000002', 'TT-20261115-01', '2026-11-15', '2026-11-29', 'Weekly cleans for November.',
   null, 'b0000000-0000-0000-0000-000000000002', 340.00, 34.00),
  ('f1000000-0000-0000-0000-000000000003', 'TT-20261101-01', '2026-11-01', '2026-11-15', 'Thank you for your business.',
```

with:

```sql
  ('f1000000-0000-0000-0000-000000000001', 'TT-20261201-01', '2026-12-01', '2026-12-15', null,
   'd0000000-0000-0000-0000-000000000001', null, 240.00, 24.00),
  ('f1000000-0000-0000-0000-000000000002', 'TT-20261115-01', '2026-11-15', '2026-11-29', 'Weekly cleans for November.',
   null, 'b0000000-0000-0000-0000-000000000003', 170.00, 17.00),
  ('f1000000-0000-0000-0000-000000000003', 'TT-20261101-01', '2026-11-01', '2026-11-15', 'Thank you for your business.',
```

and in the same file (`supabase/seeds/23_invoices.sql`), replace:

```sql
  ('f1000000-0000-0000-0000-000000000001', 1, 'Regular clean, 2 BR', 2.00, 120.00),
  ('f1000000-0000-0000-0000-000000000002', 1, 'Weekly clean, subcontracted', 4.00, 85.00),
  ('f1000000-0000-0000-0000-000000000003', 1, 'Move-out clean, 4 BR', 1.00, 500.00),
```

with:

```sql
  ('f1000000-0000-0000-0000-000000000001', 1, 'Regular clean, 2 BR', 2.00, 120.00),
  ('f1000000-0000-0000-0000-000000000002', 1, 'Weekly clean, subcontracted', 2.00, 85.00),
  ('f1000000-0000-0000-0000-000000000003', 1, 'Move-out clean, 4 BR', 1.00, 500.00),
```

and in the same file (`supabase/seeds/23_invoices.sql`), replace:

```sql
-- 2b. The cleaning jobs they cover. 02 (billed to Total Home Care) covers four Done jobs of its client
-- Parker Thornbury (T3C-F81). Only a draft takes links, so a re-run adds none once it has moved on.
insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
select v.invoice_id::uuid, v.cleaning_job_id::uuid
from (values
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000025'),
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000116'),
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000220'),
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000351')
) as v(invoice_id, cleaning_job_id)
```

with:

```sql
-- 2b. The cleaning jobs they cover. 02 (billed to Maids in Pink) covers two Done jobs of its client
-- Wren Whitcombe (T3C-F81, T3C-S84). Only a draft takes links, so a re-run adds none once it has moved on.
insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
select v.invoice_id::uuid, v.cleaning_job_id::uuid
from (values
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000007'),
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000193')
) as v(invoice_id, cleaning_job_id)
```

**Gate:**

```bash
test ! -e supabase/seeds/invoice_templates/total-home-care.html && echo "deleted"
grep -rniE "total home care|totalhomecare|b0000000-0000-0000-0000-000000000002" supabase/seeds || echo "clean"
```

**Expect:** `deleted` then `clean`.

#### Step 2. Remove Parker Thornbury's properties, cleaning jobs, assignments, types and feedback

Edit `supabase/seeds/12_properties.sql` — replace:

```sql
-- Downsized on 2026-12-03 from 239 clients and 432 jobs to 10 clients (with every job, property,
-- assignment and feedback of theirs) so the demo data is easy to follow.
-- Needs 05_property_types.sql and 08_clients.sql. Fixed ids make it safe to run more than once.

-- Properties (36)
```

with:

```sql
-- Downsized on 2026-12-03 from 239 clients and 432 jobs to 9 clients (with every job, property,
-- assignment and feedback of theirs) so the demo data is easy to follow.
-- Needs 05_property_types.sql and 08_clients.sql. Fixed ids make it safe to run more than once.

-- Properties (33)
```

and in `supabase/seeds/12_properties.sql`, replace:

```sql
  ('e2000000-0000-0000-0000-000000000019', 'e1000000-0000-0000-0000-000000000018', 'House', '', '8651 Birchwood Crescent', 'Edmonton', 'AB', 'T5M 6O3', 'CA'),
  ('e2000000-0000-0000-0000-000000000024', 'e1000000-0000-0000-0000-000000000023', 'House', '', '1796 Aspen Grove Court', 'Leduc', 'AB', 'T0P 2U5', 'CA'),
  ('e2000000-0000-0000-0000-000000000040', 'e1000000-0000-0000-0000-000000000018', 'House', '', '5815 Harbour View Close', 'Leduc', 'AB', 'T5L 9S6', 'CA'),
```

with:

```sql
  ('e2000000-0000-0000-0000-000000000019', 'e1000000-0000-0000-0000-000000000018', 'House', '', '8651 Birchwood Crescent', 'Edmonton', 'AB', 'T5M 6O3', 'CA'),
  ('e2000000-0000-0000-0000-000000000040', 'e1000000-0000-0000-0000-000000000018', 'House', '', '5815 Harbour View Close', 'Leduc', 'AB', 'T5L 9S6', 'CA'),
```

and in `supabase/seeds/12_properties.sql`, replace:

```sql
  ('e2000000-0000-0000-0000-000000000063', 'e1000000-0000-0000-0000-000000000052', 'House', '', '26151 Riverbend Road', 'Spruce Grove', 'AB', 'T8W 3G7', 'CA'),
  ('e2000000-0000-0000-0000-000000000096', 'e1000000-0000-0000-0000-000000000023', 'House', '', '24866 Ravine Street', 'Edmonton', 'AB', 'T7W 3I7', 'CA'),
  ('e2000000-0000-0000-0000-000000000139', 'e1000000-0000-0000-0000-000000000043', 'House', '1000', '16712 Juniper Road', 'Leduc', 'AB', 'T6A 3L5', 'CA'),
```

with:

```sql
  ('e2000000-0000-0000-0000-000000000063', 'e1000000-0000-0000-0000-000000000052', 'House', '', '26151 Riverbend Road', 'Spruce Grove', 'AB', 'T8W 3G7', 'CA'),
  ('e2000000-0000-0000-0000-000000000139', 'e1000000-0000-0000-0000-000000000043', 'House', '1000', '16712 Juniper Road', 'Leduc', 'AB', 'T6A 3L5', 'CA'),
```

and in `supabase/seeds/12_properties.sql`, replace:

```sql
  ('e2000000-0000-0000-0000-000000000267', 'e1000000-0000-0000-0000-000000000124', 'House', '', '29786 Fairview Court', 'Beaumont', 'AB', 'T0B 8O3', 'CA'),
  ('e2000000-0000-0000-0000-000000000269', 'e1000000-0000-0000-0000-000000000023', 'House', '', '1216 Valleyview Avenue', 'Sherwood Park', 'AB', 'T2W 4I9', 'CA'),
  ('e2000000-0000-0000-0000-000000000270', 'e1000000-0000-0000-0000-000000000124', 'House', '', '17539 Valleyview Boulevard', 'Edmonton', 'AB', 'T4U 9A5', 'CA'),
```

with:

```sql
  ('e2000000-0000-0000-0000-000000000267', 'e1000000-0000-0000-0000-000000000124', 'House', '', '29786 Fairview Court', 'Beaumont', 'AB', 'T0B 8O3', 'CA'),
  ('e2000000-0000-0000-0000-000000000270', 'e1000000-0000-0000-0000-000000000124', 'House', '', '17539 Valleyview Boulevard', 'Edmonton', 'AB', 'T4U 9A5', 'CA'),
```

Edit `supabase/seeds/13_cleaning_jobs.sql` — replace:

```sql
-- Downsized on 2026-12-03 from 239 clients and 432 jobs to 10 clients (with every job, property,
-- assignment and feedback of theirs) so the demo data is easy to follow.
-- Needs 04_cleaning_statuses.sql, 08_clients.sql, 09_contacts.sql and 12_properties.sql.
-- Fixed ids make it safe to run more than once. Past jobs are Done; jobs on or after 2026-11-27
-- are In Progress, Confirmed or Booked.

-- Cleaning jobs (48). Schedules are Edmonton wall clock times.
```

with:

```sql
-- Downsized on 2026-12-03 from 239 clients and 432 jobs to 9 clients (with every job, property,
-- assignment and feedback of theirs) so the demo data is easy to follow.
-- Needs 04_cleaning_statuses.sql, 08_clients.sql, 09_contacts.sql and 12_properties.sql.
-- Fixed ids make it safe to run more than once. Past jobs are Done; jobs on or after 2026-11-27
-- are In Progress, Confirmed or Booked.

-- Cleaning jobs (44). Schedules are Edmonton wall clock times.
```

and in `supabase/seeds/13_cleaning_jobs.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000019', '2026-11-06 09:00', 'e1000000-0000-0000-0000-000000000018', 'e2000000-0000-0000-0000-000000000019', 'Done', '4', '2', '140.00', 'Indoor cat only', '4 hr regular clean'),
  ('e3000000-0000-0000-0000-000000000025', '2026-11-06 14:00', 'e1000000-0000-0000-0000-000000000023', 'e2000000-0000-0000-0000-000000000024', 'Done', '8', '2', '280.00', 'Two small dogs, do not let them out front', '8 hr deep clean'),
  ('e3000000-0000-0000-0000-000000000044', '2026-11-13 09:00', 'e1000000-0000-0000-0000-000000000018', 'e2000000-0000-0000-0000-000000000040', 'Done', '5', '3', '175.00', 'Bird in the living room, keep the cage covered', '5 hr regular clean'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000019', '2026-11-06 09:00', 'e1000000-0000-0000-0000-000000000018', 'e2000000-0000-0000-0000-000000000019', 'Done', '4', '2', '140.00', 'Indoor cat only', '4 hr regular clean'),
  ('e3000000-0000-0000-0000-000000000044', '2026-11-13 09:00', 'e1000000-0000-0000-0000-000000000018', 'e2000000-0000-0000-0000-000000000040', 'Done', '5', '3', '175.00', 'Bird in the living room, keep the cage covered', '5 hr regular clean'),
```

and in `supabase/seeds/13_cleaning_jobs.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000078', '2026-11-28 00:00', 'e1000000-0000-0000-0000-000000000052', 'e2000000-0000-0000-0000-000000000063', 'Booked', '3', '1', '105.00', '', '3 hr deep clean: fridge'),
  ('e3000000-0000-0000-0000-000000000116', '2026-10-09 10:00', 'e1000000-0000-0000-0000-000000000023', 'e2000000-0000-0000-0000-000000000096', 'Done', '6', '2', '210.00', 'Rabbit in an indoor pen', '6 hr regular clean'),
  ('e3000000-0000-0000-0000-000000000117', '2026-10-09 12:00', 'e1000000-0000-0000-0000-000000000018', 'e2000000-0000-0000-0000-000000000040', 'Done', '5', '1', '175.00', '', '5 hr regular clean'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000078', '2026-11-28 00:00', 'e1000000-0000-0000-0000-000000000052', 'e2000000-0000-0000-0000-000000000063', 'Booked', '3', '1', '105.00', '', '3 hr deep clean: fridge'),
  ('e3000000-0000-0000-0000-000000000117', '2026-10-09 12:00', 'e1000000-0000-0000-0000-000000000018', 'e2000000-0000-0000-0000-000000000040', 'Done', '5', '1', '175.00', '', '5 hr regular clean'),
```

and in `supabase/seeds/13_cleaning_jobs.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000208', '2026-09-30 09:00', 'e1000000-0000-0000-0000-000000000124', 'e2000000-0000-0000-0000-000000000157', 'Done', '8', '2', '280.00', '', '8 hr regular clean'),
  ('e3000000-0000-0000-0000-000000000220', '2026-09-16 10:00', 'e1000000-0000-0000-0000-000000000023', 'e2000000-0000-0000-0000-000000000024', 'Done', '6', '2', '210.00', '', '6 hr regular clean'),
  ('e3000000-0000-0000-0000-000000000227', '2026-09-18 09:00', 'e1000000-0000-0000-0000-000000000018', 'e2000000-0000-0000-0000-000000000142', 'Done', '5', '1', '175.00', 'Two dogs and a fish tank', '5 hr regular clean'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000208', '2026-09-30 09:00', 'e1000000-0000-0000-0000-000000000124', 'e2000000-0000-0000-0000-000000000157', 'Done', '8', '2', '280.00', '', '8 hr regular clean'),
  ('e3000000-0000-0000-0000-000000000227', '2026-09-18 09:00', 'e1000000-0000-0000-0000-000000000018', 'e2000000-0000-0000-0000-000000000142', 'Done', '5', '1', '175.00', 'Two dogs and a fish tank', '5 hr regular clean'),
```

and in `supabase/seeds/13_cleaning_jobs.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000349', '2026-08-18 11:30', 'e1000000-0000-0000-0000-000000000124', 'e2000000-0000-0000-0000-000000000267', 'Done', '4', '2', '140.00', '', '4 hr regular clean'),
  ('e3000000-0000-0000-0000-000000000351', '2026-08-19 02:00', 'e1000000-0000-0000-0000-000000000023', 'e2000000-0000-0000-0000-000000000269', 'Done', '8', '2', '280.00', '', '8 hr deep clean'),
  ('e3000000-0000-0000-0000-000000000352', '2026-08-19 02:10', 'e1000000-0000-0000-0000-000000000124', 'e2000000-0000-0000-0000-000000000270', 'Done', '4', '2', '140.00', '', '4 hr regular clean'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000349', '2026-08-18 11:30', 'e1000000-0000-0000-0000-000000000124', 'e2000000-0000-0000-0000-000000000267', 'Done', '4', '2', '140.00', '', '4 hr regular clean'),
  ('e3000000-0000-0000-0000-000000000352', '2026-08-19 02:10', 'e1000000-0000-0000-0000-000000000124', 'e2000000-0000-0000-0000-000000000270', 'Done', '4', '2', '140.00', '', '4 hr regular clean'),
```

Edit `supabase/seeds/14_cleaning_job_assignments.sql` — replace:

```sql
-- Assigned cleaners (79), from the roster in 10_cleaners.sql
```

with:

```sql
-- Assigned cleaners (71), from the roster in 10_cleaners.sql
```

and in `supabase/seeds/14_cleaning_job_assignments.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000019', 'Leigha', 'Fairweather'),
  ('e3000000-0000-0000-0000-000000000025', 'Nilda', 'Sorrento'),
  ('e3000000-0000-0000-0000-000000000025', 'Leigha', 'Fairweather'),
  ('e3000000-0000-0000-0000-000000000044', 'Aimee', 'Calloway'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000019', 'Leigha', 'Fairweather'),
  ('e3000000-0000-0000-0000-000000000044', 'Aimee', 'Calloway'),
```

and in `supabase/seeds/14_cleaning_job_assignments.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000073', 'Nilda', 'Sorrento'),
  ('e3000000-0000-0000-0000-000000000116', 'Nilda', 'Sorrento'),
  ('e3000000-0000-0000-0000-000000000116', 'Lynn', 'Orchard'),
  ('e3000000-0000-0000-0000-000000000117', 'Aimee', 'Calloway'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000073', 'Nilda', 'Sorrento'),
  ('e3000000-0000-0000-0000-000000000117', 'Aimee', 'Calloway'),
```

and in `supabase/seeds/14_cleaning_job_assignments.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000208', 'Lynn', 'Orchard'),
  ('e3000000-0000-0000-0000-000000000220', 'Nilda', 'Sorrento'),
  ('e3000000-0000-0000-0000-000000000220', 'Sheng', 'Whitlock'),
  ('e3000000-0000-0000-0000-000000000227', 'Aimee', 'Calloway'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000208', 'Lynn', 'Orchard'),
  ('e3000000-0000-0000-0000-000000000227', 'Aimee', 'Calloway'),
```

and in `supabase/seeds/14_cleaning_job_assignments.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000349', 'Lynn', 'Orchard'),
  ('e3000000-0000-0000-0000-000000000351', 'Nilda', 'Sorrento'),
  ('e3000000-0000-0000-0000-000000000351', 'Lynn', 'Orchard'),
  ('e3000000-0000-0000-0000-000000000352', 'Lynn', 'Orchard'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000349', 'Lynn', 'Orchard'),
  ('e3000000-0000-0000-0000-000000000352', 'Lynn', 'Orchard'),
```

Edit `supabase/seeds/15_cleaning_job_cleaning_types.sql` — replace:

```sql
-- Cleaning types per job (48)
```

with:

```sql
-- Cleaning types per job (44)
```

and in `supabase/seeds/15_cleaning_job_cleaning_types.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000019', 'Regular'),
  ('e3000000-0000-0000-0000-000000000025', 'Deep'),
  ('e3000000-0000-0000-0000-000000000044', 'Regular'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000019', 'Regular'),
  ('e3000000-0000-0000-0000-000000000044', 'Regular'),
```

and in `supabase/seeds/15_cleaning_job_cleaning_types.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000078', 'Deep'),
  ('e3000000-0000-0000-0000-000000000116', 'Regular'),
  ('e3000000-0000-0000-0000-000000000117', 'Regular'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000078', 'Deep'),
  ('e3000000-0000-0000-0000-000000000117', 'Regular'),
```

and in `supabase/seeds/15_cleaning_job_cleaning_types.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000208', 'Regular'),
  ('e3000000-0000-0000-0000-000000000220', 'Regular'),
  ('e3000000-0000-0000-0000-000000000227', 'Regular'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000208', 'Regular'),
  ('e3000000-0000-0000-0000-000000000227', 'Regular'),
```

and in `supabase/seeds/15_cleaning_job_cleaning_types.sql`, replace:

```sql
  ('e3000000-0000-0000-0000-000000000349', 'Regular'),
  ('e3000000-0000-0000-0000-000000000351', 'Deep'),
  ('e3000000-0000-0000-0000-000000000352', 'Regular'),
```

with:

```sql
  ('e3000000-0000-0000-0000-000000000349', 'Regular'),
  ('e3000000-0000-0000-0000-000000000352', 'Regular'),
```

Edit `supabase/seeds/16_cleaning_feedbacks.sql` — replace:

```sql
-- Feedback (12), left the day after the clean
insert into public.cleaning_feedbacks (id, cleaning_job_id, rating, feedback, created_at)
select v.id::uuid, j.id, v.rating::integer, v.feedback, j.schedule + interval '1 day'
from (values
  ('e4000000-0000-0000-0000-000000000341', 'e3000000-0000-0000-0000-000000000341', '4', 'Happy with the result.'),
  ('e4000000-0000-0000-0000-000000000343', 'e3000000-0000-0000-0000-000000000343', '2', 'Not quite what we expected.'),
  ('e4000000-0000-0000-0000-000000000344', 'e3000000-0000-0000-0000-000000000344', '2', 'Some areas were missed.'),
  ('e4000000-0000-0000-0000-000000000349', 'e3000000-0000-0000-0000-000000000349', '2', 'Not quite what we expected.'),
  ('e4000000-0000-0000-0000-000000000351', 'e3000000-0000-0000-0000-000000000351', '4', 'Very good clean overall.'),
  ('e4000000-0000-0000-0000-000000000352', 'e3000000-0000-0000-0000-000000000352', '2', 'Not quite what we expected.'),
```

with:

```sql
-- Feedback (11), left the day after the clean
insert into public.cleaning_feedbacks (id, cleaning_job_id, rating, feedback, created_at)
select v.id::uuid, j.id, v.rating::integer, v.feedback, j.schedule + interval '1 day'
from (values
  ('e4000000-0000-0000-0000-000000000341', 'e3000000-0000-0000-0000-000000000341', '4', 'Happy with the result.'),
  ('e4000000-0000-0000-0000-000000000343', 'e3000000-0000-0000-0000-000000000343', '2', 'Not quite what we expected.'),
  ('e4000000-0000-0000-0000-000000000344', 'e3000000-0000-0000-0000-000000000344', '2', 'Some areas were missed.'),
  ('e4000000-0000-0000-0000-000000000349', 'e3000000-0000-0000-0000-000000000349', '2', 'Not quite what we expected.'),
  ('e4000000-0000-0000-0000-000000000352', 'e3000000-0000-0000-0000-000000000352', '2', 'Not quite what we expected.'),
```

**Gate:**

```bash
pnpm db:reset
git diff --stat -- src/types/database.types.ts
```

**Expect:** `pnpm db:reset` finishes without error; `git diff --stat -- src/types/database.types.ts` prints nothing (no schema change). **Otherwise stop and report.**

#### Step 3. Update the eight pgTAP seed tests

Edit `supabase/tests/database/seed.test.sql` — replace:

```sql
select set_eq(
  $$select name from public.companies$$,
  $$values ('The Tidy Team'), ('Total Home Care'), ('Maids in Pink'), ('Diamond MIP')$$,
  'seed creates exactly the four companies'
);

-- Re-run the seed insert: it must not create duplicates.
insert into public.companies (name) values
  ('The Tidy Team'),
  ('Total Home Care'),
  ('Maids in Pink'),
  ('Diamond MIP')
on conflict (name) do nothing;

select is(
  (select count(*) from public.companies),
  4::bigint,
  'seeding twice creates no duplicate companies'
);
```

with:

```sql
select set_eq(
  $$select name from public.companies$$,
  $$values ('The Tidy Team'), ('Maids in Pink'), ('Diamond MIP')$$,
  'seed creates exactly the three companies'
);

-- Re-run the seed insert: it must not create duplicates.
insert into public.companies (name) values
  ('The Tidy Team'),
  ('Maids in Pink'),
  ('Diamond MIP')
on conflict (name) do nothing;

select is(
  (select count(*) from public.companies),
  3::bigint,
  'seeding twice creates no duplicate companies'
);
```

Edit `supabase/tests/database/companies_works_for_seed.test.sql` — replace:

```sql
select is(
  (select count(*) from public.companies c join public.companies p on p.id = c.works_for_company_id
    where p.name = 'The Tidy Team' and c.name in ('Total Home Care', 'Maids in Pink', 'Diamond MIP')),
  3::bigint,
  'Total Home Care, Maids in Pink and Diamond MIP work for The Tidy Team'
);

select is(
  (select count(*) from public.companies where works_for_company_id is not null),
  3::bigint,
  'those three are the only subcontractors in the seed'
);
```

with:

```sql
select is(
  (select count(*) from public.companies c join public.companies p on p.id = c.works_for_company_id
    where p.name = 'The Tidy Team' and c.name in ('Maids in Pink', 'Diamond MIP')),
  2::bigint,
  'Maids in Pink and Diamond MIP work for The Tidy Team'
);

select is(
  (select count(*) from public.companies where works_for_company_id is not null),
  2::bigint,
  'those two are the only subcontractors in the seed'
);
```

Edit `supabase/tests/database/color_motifs.test.sql` — replace:

```sql
select results_eq(
  $$select name, color_motif from public.companies
    where name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') order by name$$,
  $$values ('Diamond MIP', 'blue'), ('Maids in Pink', 'magenta'), ('The Tidy Team', 'red'), ('Total Home Care', 'cyan')$$,
  'the seeded companies have their colours'
);
```

with:

```sql
select results_eq(
  $$select name, color_motif from public.companies
    where name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP') order by name$$,
  $$values ('Diamond MIP', 'blue'), ('Maids in Pink', 'magenta'), ('The Tidy Team', 'red')$$,
  'the seeded companies have their colours'
);
```

Edit `supabase/tests/database/seed_contacts.test.sql` — replace:

```sql
select is(
  (select count(*) from public.contacts where id::text like 'e0000000%'),
  17::bigint,
  'the seed has 17 contacts (09_contacts.sql)'
);

-- Re-run one seed insert: it must not create a duplicate.
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('e0000000-0000-0000-0000-000000000101', 'e1000000-0000-0000-0000-000000000001', 'Parker', 'Bexley', '+1 780 555 0101')
on conflict (id) do nothing;

select is(
  (select count(*) from public.contacts where id::text like 'e0000000%'),
  17::bigint,
  'seeding twice creates no duplicate contacts'
);
```

with:

```sql
select is(
  (select count(*) from public.contacts where id::text like 'e0000000%'),
  16::bigint,
  'the seed has 16 contacts (09_contacts.sql)'
);

-- Re-run one seed insert: it must not create a duplicate.
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('e0000000-0000-0000-0000-000000000101', 'e1000000-0000-0000-0000-000000000001', 'Parker', 'Bexley', '+1 780 555 0101')
on conflict (id) do nothing;

select is(
  (select count(*) from public.contacts where id::text like 'e0000000%'),
  16::bigint,
  'seeding twice creates no duplicate contacts'
);
```

Edit `supabase/tests/database/seed_cleaning_jobs.test.sql` — replace:

```sql
select is(
  (select count(*) from public.cleaning_jobs where id::text like 'e3000000%'),
  48::bigint,
  'the seed has 48 cleaning jobs'
);

select is(
  (select count(*) from public.cleaning_jobs j join public.properties p on p.id = j.property_id
     where j.id::text like 'e3000000%' and p.client_id <> j.client_id),
  0::bigint,
  'every seeded job uses a property that belongs to its client'
);

select is(
  (select count(*) from public.cleaning_jobs j join public.cleaning_statuses s on s.id = j.cleaning_status_id
     where j.id::text like 'e3000000%' and s.name = 'Done'),
  42::bigint,
  'past jobs are Done'
);

select is(
  (select count(*) from public.cleaning_jobs j
     where j.id::text like 'e3000000%'
       and not exists (select 1 from public.cleaning_job_cleaning_types t where t.cleaning_job_id = j.id)),
  0::bigint,
  'every seeded job has at least one cleaning type'
);

select is(
  (select count(*) from public.cleaning_job_assignments a where a.cleaning_job_id::text like 'e3000000%'),
  79::bigint,
  'the seed has 79 cleaner assignments'
);

select is(
  (select count(*) from public.cleaning_feedbacks f where f.id::text like 'e4000000%'),
  12::bigint,
  'the seed has 12 feedbacks'
);

select is(
  (select max(total_count) from public.get_cleaning_jobs(p_page_size => 100, p_time_zone => 'America/Edmonton')),
  48::bigint,
  'get_cleaning_jobs counts every seeded job'
);
```

with:

```sql
select is(
  (select count(*) from public.cleaning_jobs where id::text like 'e3000000%'),
  44::bigint,
  'the seed has 44 cleaning jobs'
);

select is(
  (select count(*) from public.cleaning_jobs j join public.properties p on p.id = j.property_id
     where j.id::text like 'e3000000%' and p.client_id <> j.client_id),
  0::bigint,
  'every seeded job uses a property that belongs to its client'
);

select is(
  (select count(*) from public.cleaning_jobs j join public.cleaning_statuses s on s.id = j.cleaning_status_id
     where j.id::text like 'e3000000%' and s.name = 'Done'),
  38::bigint,
  'past jobs are Done'
);

select is(
  (select count(*) from public.cleaning_jobs j
     where j.id::text like 'e3000000%'
       and not exists (select 1 from public.cleaning_job_cleaning_types t where t.cleaning_job_id = j.id)),
  0::bigint,
  'every seeded job has at least one cleaning type'
);

select is(
  (select count(*) from public.cleaning_job_assignments a where a.cleaning_job_id::text like 'e3000000%'),
  71::bigint,
  'the seed has 71 cleaner assignments'
);

select is(
  (select count(*) from public.cleaning_feedbacks f where f.id::text like 'e4000000%'),
  11::bigint,
  'the seed has 11 feedbacks'
);

select is(
  (select max(total_count) from public.get_cleaning_jobs(p_page_size => 100, p_time_zone => 'America/Edmonton')),
  44::bigint,
  'get_cleaning_jobs counts every seeded job'
);
```

and in `supabase/tests/database/seed_cleaning_jobs.test.sql`, replace:

```sql
select is(
  (select count(*) from public.cleaning_jobs where id::text like 'e3000000%' and pets is not null),
  14::bigint,
  '14 demo jobs have pets'
);
```

with:

```sql
select is(
  (select count(*) from public.cleaning_jobs where id::text like 'e3000000%' and pets is not null),
  12::bigint,
  '12 demo jobs have pets'
);
```

Edit `supabase/tests/database/seed_cleaning_job_areas_items.test.sql` — replace:

```sql
select is(
  (select count(*) from public.cleaning_job_areas where cleaning_job_id::text like 'e3000000%'),
  217::bigint,
  'the seed has 217 job areas (215 from the cleaning types and 2 basements)'
);
```

with:

```sql
select is(
  (select count(*) from public.cleaning_job_areas where cleaning_job_id::text like 'e3000000%'),
  195::bigint,
  'the seed has 195 job areas (193 from the cleaning types and 2 basements)'
);
```

Edit `supabase/tests/database/invoice_templates_seed.test.sql` — replace:

```sql
select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')),
  7::bigint,
  'seed creates four templates for The Tidy Team and one for each other company'
);

select is(
  (select count(*) from public.companies c where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and not exists (select 1 from public.invoice_templates t where t.company_id = c.id)),
  0::bigint,
  'every company has a template'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id
    where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')
      and t.template ilike '<!doctype html>%' and t.template ilike '%</html>%' and t.template ilike '%<style>%'),
  7::bigint,
  'every seeded template is a full HTML page with its CSS inside'
);

select is(
  (select count(*) from public.companies c join public.company_billing_details b on b.company_id = c.id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and b.invoice_email is not null and b.gst_percent is not null),
  4::bigint,
  'every seeded company has an invoice email and GST rate'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and t.version = 1 and t.draft = false and t.locked = false),
  7::bigint,
  'every seeded template is version 1, approved and not locked'
);

select is(
  (select array_agg(variant order by variant) from (
     select distinct on (variant) variant from public.invoice_templates
      where company_id = 'b0000000-0000-0000-0000-000000000001' and not draft
      order by variant, version desc) current),
  array['bold-header', 'classic', 'modern', 'two-tone'],
  'The Tidy Team has one current template for each of the four styles'
);

select is(
  (select count(*) from public.invoice_templates where company_id <> 'b0000000-0000-0000-0000-000000000001' and company_id in (select id from public.companies where name in ('Total Home Care', 'Maids in Pink', 'Diamond MIP')) and variant <> 'classic'),
  0::bigint,
  'the other companies keep their one classic template'
);
```

with:

```sql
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

select is(
  (select array_agg(variant order by variant) from (
     select distinct on (variant) variant from public.invoice_templates
      where company_id = 'b0000000-0000-0000-0000-000000000001' and not draft
      order by variant, version desc) current),
  array['bold-header', 'classic', 'modern', 'two-tone'],
  'The Tidy Team has one current template for each of the four styles'
);

select is(
  (select count(*) from public.invoice_templates where company_id <> 'b0000000-0000-0000-0000-000000000001' and company_id in (select id from public.companies where name in ('Maids in Pink', 'Diamond MIP')) and variant <> 'classic'),
  0::bigint,
  'the other companies keep their one classic template'
);
```

Edit `supabase/tests/database/company_billing_details_seed.test.sql` — replace:

```sql
select plan(9);

select hasnt_column('public', 'companies', 'invoice_email', 'companies no longer has invoice_email');
select hasnt_column('public', 'companies', 'gst_percent', 'companies no longer has gst_percent');

select is(
  (select count(*) from public.companies c
    where not exists (select 1 from public.company_billing_details b where b.company_id = c.id)),
  0::bigint,
  'every company has a billing row'
);

select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')
      and b.invoice_email is not null and b.gst_percent is not null),
  4::bigint,
  'every seeded company has an invoice email and GST rate'
);

-- The Tidy Team: the address and billing rows and every contact detail are filled.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'The Tidy Team'
      and b.address_line_1 is not null and b.address_line_2 is not null and b.city is not null
      and b.province_state is not null and b.postal_code is not null and b.country_code is not null
      and c.email is not null and c.contact_no is not null and c.messenger_link is not null
      and c.whatsapp is not null),
  1::bigint,
  'The Tidy Team has every billing and contact detail filled'
);

-- Total Home Care: an address and an email only.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'Total Home Care'
      and b.address_line_1 is not null and b.city is not null and b.country_code is not null
      and c.email is not null and c.contact_no is not null
      and b.address_line_2 is null and c.messenger_link is null and c.whatsapp is null),
  1::bigint,
  'Total Home Care has an address and email only'
);

-- Maids in Pink: contact methods only.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'Maids in Pink'
      and c.contact_no is not null and c.messenger_link is not null and c.whatsapp is not null
      and b.address_line_1 is null and b.city is null and b.country_code is null and c.email is null),
  1::bigint,
  'Maids in Pink has contact methods only'
);

-- Diamond MIP: no address or contact details.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'Diamond MIP'
      and b.address_line_1 is null and b.address_line_2 is null and b.city is null
      and b.province_state is null and b.postal_code is null and b.country_code is null
      and c.email is null and c.contact_no is null and c.messenger_link is null and c.whatsapp is null),
  1::bigint,
  'Diamond MIP has no address or contact details'
);

select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where b.gst_percent = 10
      and ((c.name = 'The Tidy Team' and b.invoice_email = 'accounts@tidyteam.example')
        or (c.name = 'Total Home Care' and b.invoice_email = 'accounts@totalhomecare.example')
        or (c.name = 'Maids in Pink' and b.invoice_email = 'accounts@maidsinpink.example')
        or (c.name = 'Diamond MIP' and b.invoice_email = 'accounts@diamondmip.example'))),
  4::bigint,
  'the invoice email and GST rate are unchanged'
);
```

with:

```sql
select plan(8);

select hasnt_column('public', 'companies', 'invoice_email', 'companies no longer has invoice_email');
select hasnt_column('public', 'companies', 'gst_percent', 'companies no longer has gst_percent');

select is(
  (select count(*) from public.companies c
    where not exists (select 1 from public.company_billing_details b where b.company_id = c.id)),
  0::bigint,
  'every company has a billing row'
);

select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP')
      and b.invoice_email is not null and b.gst_percent is not null),
  3::bigint,
  'every seeded company has an invoice email and GST rate'
);

-- The Tidy Team: the address and billing rows and every contact detail are filled.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'The Tidy Team'
      and b.address_line_1 is not null and b.address_line_2 is not null and b.city is not null
      and b.province_state is not null and b.postal_code is not null and b.country_code is not null
      and c.email is not null and c.contact_no is not null and c.messenger_link is not null
      and c.whatsapp is not null),
  1::bigint,
  'The Tidy Team has every billing and contact detail filled'
);

-- Maids in Pink: contact methods only.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'Maids in Pink'
      and c.contact_no is not null and c.messenger_link is not null and c.whatsapp is not null
      and b.address_line_1 is null and b.city is null and b.country_code is null and c.email is null),
  1::bigint,
  'Maids in Pink has contact methods only'
);

-- Diamond MIP: no address or contact details.
select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where c.name = 'Diamond MIP'
      and b.address_line_1 is null and b.address_line_2 is null and b.city is null
      and b.province_state is null and b.postal_code is null and b.country_code is null
      and c.email is null and c.contact_no is null and c.messenger_link is null and c.whatsapp is null),
  1::bigint,
  'Diamond MIP has no address or contact details'
);

select is(
  (select count(*) from public.company_billing_details b join public.companies c on c.id = b.company_id
    where b.gst_percent = 10
      and ((c.name = 'The Tidy Team' and b.invoice_email = 'accounts@tidyteam.example')
        or (c.name = 'Maids in Pink' and b.invoice_email = 'accounts@maidsinpink.example')
        or (c.name = 'Diamond MIP' and b.invoice_email = 'accounts@diamondmip.example'))),
  3::bigint,
  'the invoice email and GST rate are unchanged'
);
```

**Gate:**

```bash
pnpm test:db
```

**Expect:** `Result: PASS` across all pgTAP test files. **Otherwise stop and report.**

**Commit for Phase 1:** 1.

---

### Phase 2: Deno edge-function tests

#### Step 4. Replace Total Home Care fixtures in `supabase/functions/render-invoice/`

Edit `supabase/functions/render-invoice/index.test.ts` — replace:

```ts
      company_billing_details: {
        invoice_email: 'ap@thc.test',
        address_line_1: null,
        address_line_2: null,
        city: null,
        province_state: null,
        postal_code: null,
        country_code: null,
      },
      companies: { name: 'Total Home Care', contact_no: '780-555-0199' },
    },
    { gst_percent: 5, subtotal: 0, gst_amount: 0, total: 0, lines: [] },
  )
  const res = await handler(
    post({
      draft: {
        issued_by_company_id: ISSUER,
        client_id: null,
        bill_to_company_id: '00000000-0000-0000-0000-0000000000b1',
        variant: 'classic',
        invoice_date: '2026-12-01',
        lines: [],
      },
    }),
    db,
  )
  assertEquals(res.status, 200)
  assertEquals((await res.json()).html, '780-555-0199|ap@thc.test|780-555-0199|Total Home Care')
```

with:

```ts
      company_billing_details: {
        invoice_email: 'ap@mip.test',
        address_line_1: null,
        address_line_2: null,
        city: null,
        province_state: null,
        postal_code: null,
        country_code: null,
      },
      companies: { name: 'Maids in Pink', contact_no: '780-555-0199' },
    },
    { gst_percent: 5, subtotal: 0, gst_amount: 0, total: 0, lines: [] },
  )
  const res = await handler(
    post({
      draft: {
        issued_by_company_id: ISSUER,
        client_id: null,
        bill_to_company_id: '00000000-0000-0000-0000-0000000000b1',
        variant: 'classic',
        invoice_date: '2026-12-01',
        lines: [],
      },
    }),
    db,
  )
  assertEquals(res.status, 200)
  assertEquals((await res.json()).html, '780-555-0199|ap@mip.test|780-555-0199|Maids in Pink')
```

Edit `supabase/functions/render-invoice/templates.test.ts` — replace:

```ts
  billTo: {
    name: 'Total Home Care',
    address: {
      address_line_1: '200 Second Ave',
      address_line_2: 'Unit 4',
      city: 'Edmonton',
      province_state: 'AB',
      postal_code: 'T5J 0K1',
      country_code: 'CA',
    },
    email: 'accounts@thc.example',
    contactNo: '780-555-0199',
  },
```

with:

```ts
  billTo: {
    name: 'Maids in Pink',
    address: {
      address_line_1: '200 Second Ave',
      address_line_2: 'Unit 4',
      city: 'Edmonton',
      province_state: 'AB',
      postal_code: 'T5J 0K1',
      country_code: 'CA',
    },
    email: 'accounts@maidsinpink.example',
    contactNo: '780-555-0199',
  },
```

and in `supabase/functions/render-invoice/templates.test.ts`, replace:

```ts
    const shown = text(html)
    assertStringIncludes(shown, 'accounts@thc.example')
    assertStringIncludes(shown, '780-555-0199')
```

with:

```ts
    const shown = text(html)
    assertStringIncludes(shown, 'accounts@maidsinpink.example')
    assertStringIncludes(shown, '780-555-0199')
```

Edit `supabase/functions/render-invoice/view.test.ts` — replace:

```ts
Deno.test('buildView fills the contact placeholders and leaves them empty when not set', () => {
  const company = buildView(
    input({
      billTo: {
        name: 'Total Home Care',
        address: null,
        email: 'ap@thc.test',
        contactNo: '780-555-0199',
      },
    }),
  )
  assertEquals(company.company_contact_no, '403-555-0100')
  assertEquals(company.billing_name, 'Total Home Care')
  assertEquals(company.billing_email, 'ap@thc.test')
  assertEquals(company.billing_contact_no, '780-555-0199')
```

with:

```ts
Deno.test('buildView fills the contact placeholders and leaves them empty when not set', () => {
  const company = buildView(
    input({
      billTo: {
        name: 'Maids in Pink',
        address: null,
        email: 'ap@mip.test',
        contactNo: '780-555-0199',
      },
    }),
  )
  assertEquals(company.company_contact_no, '403-555-0100')
  assertEquals(company.billing_name, 'Maids in Pink')
  assertEquals(company.billing_email, 'ap@mip.test')
  assertEquals(company.billing_contact_no, '780-555-0199')
```

and in `supabase/functions/render-invoice/view.test.ts`, replace:

```ts
  assertEquals(
    renderInvoice(
      template,
      input({
        billTo: { name: 'THC', address: null, email: 'ap@thc.test', contactNo: '780-555-0199' },
      }),
    ),
    '[C:403-555-0100][E:ap@thc.test][T:780-555-0199]',
  )
```

with:

```ts
  assertEquals(
    renderInvoice(
      template,
      input({
        billTo: { name: 'MIP', address: null, email: 'ap@mip.test', contactNo: '780-555-0199' },
      }),
    ),
    '[C:403-555-0100][E:ap@mip.test][T:780-555-0199]',
  )
```

**Gate:**

```bash
pnpm test:fn
./node_modules/.bin/prettier --check supabase/functions/render-invoice/index.test.ts supabase/functions/render-invoice/templates.test.ts supabase/functions/render-invoice/view.test.ts
```

**Expect:** all Deno tests pass; Prettier reports all matched files use Prettier code style. **Otherwise stop and report.**

**Commit for Phase 2:** 2.

---

### Phase 3: frontend Vitest unit tests

#### Step 5. Replace Total Home Care in Clients, Cleaners and Cleaning Jobs unit tests

Edit `src/features/clients/pages/ClientList.test.tsx` — replace:

```tsx
const companies = [
  { id: CO1, name: 'The Tidy Team' },
  { id: CO2, name: 'Total Home Care' },
]
```

with:

```tsx
const companies = [
  { id: CO1, name: 'The Tidy Team' },
  { id: CO2, name: 'Maids in Pink' },
]
```

and in `src/features/clients/pages/ClientList.test.tsx`, replace:

```tsx
  {
    id: 'c2',
    name: 'Yara Bexley',
    company_id: 'co2',
    companies: { name: 'Total Home Care', color_motif: 'cyan' },
    preferred_cleaners: [],
    contacts: [],
  },
```

with:

```tsx
  {
    id: 'c2',
    name: 'Yara Bexley',
    company_id: 'co2',
    companies: { name: 'Maids in Pink', color_motif: 'magenta' },
    preferred_cleaners: [],
    contacts: [],
  },
```

and in `src/features/clients/pages/ClientList.test.tsx`, replace:

```tsx
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(second).getByText('Total Home Care')).toHaveClass('ant-tag-cyan')
```

with:

```tsx
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(second).getByText('Maids in Pink')).toHaveClass('ant-tag-magenta')
```

Edit `src/features/cleaners/pages/CleanerList.test.tsx` — replace:

```tsx
      {
        id: 'l2',
        cleaner_id: 'k1',
        company_id: 'co2',
        companies: { name: 'Total Home Care', color_motif: 'cyan' },
      },
```

with:

```tsx
      {
        id: 'l2',
        cleaner_id: 'k1',
        company_id: 'co2',
        companies: { name: 'Maids in Pink', color_motif: 'magenta' },
      },
```

and in `src/features/cleaners/pages/CleanerList.test.tsx`, replace:

```tsx
    const row = screen.getByRole('row', { name: /Zed Adams/ })
    expect(within(row).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    expect(within(row).getByText('Total Home Care')).toHaveClass('ant-tag-cyan')
```

with:

```tsx
    const row = screen.getByRole('row', { name: /Zed Adams/ })
    expect(within(row).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    expect(within(row).getByText('Maids in Pink')).toHaveClass('ant-tag-magenta')
```

Edit `src/features/cleaners/pages/CompanyCleanerCreate.test.tsx` — replace:

```tsx
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Total Home Care', value: 'co2' },
  ],
```

with:

```tsx
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Maids in Pink', value: 'co2' },
  ],
```

and in `src/features/cleaners/pages/CompanyCleanerCreate.test.tsx`, replace:

```tsx
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
```

with:

```tsx
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
```

Edit `src/features/cleaners/pages/CleanerEdit.test.tsx` — replace:

```tsx
      options: [
        { label: 'The Tidy Team', value: 'co1' },
        { label: 'Total Home Care', value: 'co2' },
      ],
```

with:

```tsx
      options: [
        { label: 'The Tidy Team', value: 'co1' },
        { label: 'Maids in Pink', value: 'co2' },
      ],
```

and in `src/features/cleaners/pages/CleanerEdit.test.tsx`, replace:

```tsx
  it("shows the cleaner's current companies as selected", () => {
    render(<CleanerEdit />)
    expect(screen.getByTitle('The Tidy Team')).toBeInTheDocument()
    expect(screen.queryByTitle('Total Home Care')).not.toBeInTheDocument()
  })
```

with:

```tsx
  it("shows the cleaner's current companies as selected", () => {
    render(<CleanerEdit />)
    expect(screen.getByTitle('The Tidy Team')).toBeInTheDocument()
    expect(screen.queryByTitle('Maids in Pink')).not.toBeInTheDocument()
  })
```

and in `src/features/cleaners/pages/CleanerEdit.test.tsx`, replace:

```tsx
    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
```

with:

```tsx
    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
```

Edit `src/features/cleaners/pages/CleanerCreate.test.tsx` — replace:

```tsx
      options: [
        { label: 'The Tidy Team', value: 'co1' },
        { label: 'Total Home Care', value: 'co2' },
      ],
```

with:

```tsx
      options: [
        { label: 'The Tidy Team', value: 'co1' },
        { label: 'Maids in Pink', value: 'co2' },
      ],
```

and in `src/features/cleaners/pages/CleanerCreate.test.tsx`, replace:

```tsx
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
```

with:

```tsx
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
```

Edit `src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx` — replace:

```tsx
const OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Total Home Care', value: 'co2' },
  ],
}
```

with:

```tsx
const OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Maids in Pink', value: 'co2' },
  ],
}
```

and in `src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx`, replace:

```tsx
    await choose('Company', 'Total Home Care')
    expect(await screen.findByText('No cleaners assigned yet')).toBeInTheDocument()
```

with:

```tsx
    await choose('Company', 'Maids in Pink')
    expect(await screen.findByText('No cleaners assigned yet')).toBeInTheDocument()
```

Edit `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx` — replace:

```tsx
const SELECT_OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Total Home Care', value: 'co2' },
  ],
  cleaning_types: [{ label: 'Deep', value: 'ct1' }],
}
```

with:

```tsx
const SELECT_OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Maids in Pink', value: 'co2' },
  ],
  cleaning_types: [{ label: 'Deep', value: 'ct1' }],
}
```

and in `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`, replace:

```tsx
    await choose('Company', 'Total Home Care')
    await vi.waitFor(() => {
```

with:

```tsx
    await choose('Company', 'Maids in Pink')
    await vi.waitFor(() => {
```

Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx` — replace:

```tsx
    {
      id: 'b0000000-0000-0000-0000-000000000002',
      name: 'Total Home Care',
      works_for_company_id: 'b0000000-0000-0000-0000-000000000001',
    },
```

with:

```tsx
    {
      id: 'b0000000-0000-0000-0000-000000000003',
      name: 'Maids in Pink',
      works_for_company_id: 'b0000000-0000-0000-0000-000000000001',
    },
```

and in `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`, replace:

```tsx
  it('allows multi-select only within the same company, disabling other companies checkboxes', async () => {
    const SUB_COMPANY = 'b0000000-0000-0000-0000-000000000002'
```

with:

```tsx
  it('allows multi-select only within the same company, disabling other companies checkboxes', async () => {
    const SUB_COMPANY = 'b0000000-0000-0000-0000-000000000003'
```

Edit `src/shared/invoice-prefill/invoicePrefill.test.ts` — replace:

```ts
    const subCompany = 'b0000000-0000-0000-0000-000000000002'
```

with:

```ts
    const subCompany = 'b0000000-0000-0000-0000-000000000003'
```

#### Step 6. Replace Total Home Care and Parker Thornbury in Invoices unit tests

Edit `src/features/invoices/components/InvoiceForm.test.tsx` — replace:

```tsx
const loaded = vi.hoisted(() => {
  const state: {
    billing: unknown
    homeCareBilling: unknown
    templates: unknown
    clientJob: unknown
  } = {
    clientJob: undefined,
    billing: undefined,
    homeCareBilling: undefined,
    templates: undefined,
  }
  return state
})

const TIDY = 'co-tidy'
const HOME_CARE = 'co-home'
```

with:

```tsx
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

const TIDY = 'co-tidy'
const MAIDS = 'co-maids'
```

and in `src/features/invoices/components/InvoiceForm.test.tsx`, replace:

```tsx
vi.mock('@/features/invoices/hooks/useBillingDetails', () => ({
  useBillingDetails: (companyId: string | undefined) => {
    const data = companyId === HOME_CARE ? loaded.homeCareBilling : loaded.billing
    return { data, isSuccess: data !== undefined }
  },
}))
```

with:

```tsx
vi.mock('@/features/invoices/hooks/useBillingDetails', () => ({
  useBillingDetails: (companyId: string | undefined) => {
    const data = companyId === MAIDS ? loaded.maidsBilling : loaded.billing
    return { data, isSuccess: data !== undefined }
  },
}))
```

and in `src/features/invoices/components/InvoiceForm.test.tsx`, replace:

```tsx
      data: [
        { id: HOME_CARE, name: 'Total Home Care', contact_no: '780-555-0199' },
        { id: TIDY, name: 'The Tidy Team', contact_no: '403-555-0100' },
      ],
```

with:

```tsx
      data: [
        { id: MAIDS, name: 'Maids in Pink', contact_no: '780-555-0199' },
        { id: TIDY, name: 'The Tidy Team', contact_no: '403-555-0100' },
      ],
```

and in `src/features/invoices/components/InvoiceForm.test.tsx`, replace:

```tsx
const HOME_CARE_BILLING = {
  ...TIDY_BILLING,
  company_id: HOME_CARE,
  address_line_1: '200 Second Ave',
  city: 'Edmonton',
  invoice_email: 'accounts@homecare.example',
}
```

with:

```tsx
const MAIDS_BILLING = {
  ...TIDY_BILLING,
  company_id: MAIDS,
  address_line_1: '200 Second Ave',
  city: 'Edmonton',
  invoice_email: 'accounts@maidsinpink.example',
}
```

and in `src/features/invoices/components/InvoiceForm.test.tsx`, replace:

```tsx
beforeEach(() => {
  loaded.billing = TIDY_BILLING
  loaded.homeCareBilling = HOME_CARE_BILLING
```

with:

```tsx
beforeEach(() => {
  loaded.billing = TIDY_BILLING
  loaded.maidsBilling = MAIDS_BILLING
```

and in `src/features/invoices/components/InvoiceForm.test.tsx`, replace:

```tsx
  it("shows the billed company's address, invoice email and contact number", async () => {
    renderForm()
    await userEvent.click(screen.getByText('Company'))
    expect(screen.queryByText('Billed invoice email')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    expect(screen.getByText('200 Second Ave, Edmonton, AB T5J 0A1, CA')).toBeInTheDocument()
    expect(screen.getByText('accounts@homecare.example')).toBeInTheDocument()
    expect(screen.getByText('780-555-0199')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Update company details here/ })).toBeNull()
  })
```

with:

```tsx
  it("shows the billed company's address, invoice email and contact number", async () => {
    renderForm()
    await userEvent.click(screen.getByText('Company'))
    expect(screen.queryByText('Billed invoice email')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    expect(screen.getByText('200 Second Ave, Edmonton, AB T5J 0A1, CA')).toBeInTheDocument()
    expect(screen.getByText('accounts@maidsinpink.example')).toBeInTheDocument()
    expect(screen.getByText('780-555-0199')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Update company details here/ })).toBeNull()
  })
```

and in `src/features/invoices/components/InvoiceForm.test.tsx`, replace:

```tsx
  it('shows Not set for a billed company without them and still saves', async () => {
    loaded.homeCareBilling = null
    renderForm()
    await userEvent.click(screen.getByText('Company'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    expect(screen.getByText('Billed invoice email').nextSibling).toHaveTextContent('Not set')
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: /Update company details here/ }))
    expect(navigate).toHaveBeenCalledWith(`/companies/edit/${HOME_CARE}`)
  })
```

with:

```tsx
  it('shows Not set for a billed company without them and still saves', async () => {
    loaded.maidsBilling = null
    renderForm()
    await userEvent.click(screen.getByText('Company'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    expect(screen.getByText('Billed invoice email').nextSibling).toHaveTextContent('Not set')
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: /Update company details here/ }))
    expect(navigate).toHaveBeenCalledWith(`/companies/edit/${MAIDS}`)
  })
```

and in `src/features/invoices/components/InvoiceForm.test.tsx`, replace:

```tsx
  it('bills a company other than the issuer', async () => {
    renderForm()
    await userEvent.click(screen.getByText('Company'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    // The issuer is not offered: a company never bills itself.
    expect(document.querySelector('.ant-select-item-option[title="The Tidy Team"]')).toBeNull()
    await userEvent.type(screen.getByLabelText('Item 1 description'), 'Subcontract')
    await userEvent.type(screen.getByLabelText('Item 1 unit price'), '50')
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ clientId: null, billToCompanyId: HOME_CARE }),
      )
    })
  })
```

with:

```tsx
  it('bills a company other than the issuer', async () => {
    renderForm()
    await userEvent.click(screen.getByText('Company'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    // The issuer is not offered: a company never bills itself.
    expect(document.querySelector('.ant-select-item-option[title="The Tidy Team"]')).toBeNull()
    await userEvent.type(screen.getByLabelText('Item 1 description'), 'Subcontract')
    await userEvent.type(screen.getByLabelText('Item 1 unit price'), '50')
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ clientId: null, billToCompanyId: MAIDS }),
      )
    })
  })
```

and in `src/features/invoices/components/InvoiceForm.test.tsx`, replace:

```tsx
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          billToCompanyId: HOME_CARE,
          cleaningJobIds: ['j1', 'j2'],
        }),
      )
    })
```

with:

```tsx
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          billToCompanyId: MAIDS,
          cleaningJobIds: ['j1', 'j2'],
        }),
      )
    })
```

Edit `src/features/invoices/api/fetchInvoices.test.ts` — replace:

```ts
const pageRow = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: null,
  bill_to_name: 'Total Home Care',
  bill_to_kind: 'company',
  issued_by_name: 'The Tidy Team',
  total: 239,
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
  paid_on: null,
  updated_at: '2026-12-01T10:00:00.123456+00:00',
  issued_by_color: 'red',
  bill_to_color: 'cyan',
  linked_jobs: [
    { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Parker Thornbury' },
  ],
  total_count: 42,
}
```

with:

```ts
const pageRow = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: null,
  bill_to_name: 'Maids in Pink',
  bill_to_kind: 'company',
  issued_by_name: 'The Tidy Team',
  total: 239,
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
  paid_on: null,
  updated_at: '2026-12-01T10:00:00.123456+00:00',
  issued_by_color: 'red',
  bill_to_color: 'magenta',
  linked_jobs: [{ id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Wren Whitcombe' }],
  total_count: 42,
}
```

and in `src/features/invoices/api/fetchInvoices.test.ts`, replace:

```ts
    const result = await fetchInvoices(client as unknown as AppSupabaseClient, {
      search: ' home ',
      statusIds: [SENT_STATUS_ID],
      issuerIds: ['co1'],
      billToIds: ['cl1'],
      showVoid: true,
      sortBy: 'total',
      sortDir: 'asc',
      page: 2,
      pageSize: 25,
    })
    expect(client.rpc).toHaveBeenCalledWith('get_invoices', {
      p_search: ' home ',
      p_status_ids: [SENT_STATUS_ID],
      p_include_void: true,
      p_sort_by: 'total',
      p_sort_dir: 'asc',
      p_page: 2,
      p_page_size: 25,
      p_issuer_ids: ['co1'],
      p_bill_to_ids: ['cl1'],
    })
    expect(result.total).toBe(42)
    expect(result.rows).toEqual([
      {
        id: 'i1',
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Total Home Care',
        bill_to_kind: 'company',
        issued_by_name: 'The Tidy Team',
        total: 239,
        status_id: SENT_STATUS_ID,
        status_name: 'Sent',
        paid_on: null,
        updated_at: '2026-12-01T10:00:00.123456+00:00',
        issued_by_color: 'red',
        bill_to_color: 'cyan',
        linked_jobs: [
          { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Parker Thornbury' },
        ],
      },
    ])
```

with:

```ts
    const result = await fetchInvoices(client as unknown as AppSupabaseClient, {
      search: ' maids ',
      statusIds: [SENT_STATUS_ID],
      issuerIds: ['co1'],
      billToIds: ['cl1'],
      showVoid: true,
      sortBy: 'total',
      sortDir: 'asc',
      page: 2,
      pageSize: 25,
    })
    expect(client.rpc).toHaveBeenCalledWith('get_invoices', {
      p_search: ' maids ',
      p_status_ids: [SENT_STATUS_ID],
      p_include_void: true,
      p_sort_by: 'total',
      p_sort_dir: 'asc',
      p_page: 2,
      p_page_size: 25,
      p_issuer_ids: ['co1'],
      p_bill_to_ids: ['cl1'],
    })
    expect(result.total).toBe(42)
    expect(result.rows).toEqual([
      {
        id: 'i1',
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Maids in Pink',
        bill_to_kind: 'company',
        issued_by_name: 'The Tidy Team',
        total: 239,
        status_id: SENT_STATUS_ID,
        status_name: 'Sent',
        paid_on: null,
        updated_at: '2026-12-01T10:00:00.123456+00:00',
        issued_by_color: 'red',
        bill_to_color: 'magenta',
        linked_jobs: [
          { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Wren Whitcombe' },
        ],
      },
    ])
```

Edit `src/features/invoices/pages/InvoiceList.test.tsx` — replace:

```tsx
function row(overrides: Partial<InvoiceListRow>): InvoiceListRow {
  return {
    id: 'i1',
    invoice_number: 'TT-20261201-01',
    invoice_date: '2026-12-01',
    due_date: null,
    bill_to_name: 'Total Home Care',
    bill_to_kind: 'company',
    issued_by_name: 'The Tidy Team',
    total: 1234.5,
    status_id: PAID_STATUS_ID,
    status_name: 'Paid',
    paid_on: '2026-12-05',
    updated_at: '2026-12-05T10:00:00.123456+00:00',
    issued_by_color: 'red',
    bill_to_color: 'cyan',
    linked_jobs: [],
    ...overrides,
  }
}

const rows = [
  row({
    linked_jobs: [
      { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Parker Thornbury' },
    ],
  }),
```

with:

```tsx
function row(overrides: Partial<InvoiceListRow>): InvoiceListRow {
  return {
    id: 'i1',
    invoice_number: 'TT-20261201-01',
    invoice_date: '2026-12-01',
    due_date: null,
    bill_to_name: 'Maids in Pink',
    bill_to_kind: 'company',
    issued_by_name: 'The Tidy Team',
    total: 1234.5,
    status_id: PAID_STATUS_ID,
    status_name: 'Paid',
    paid_on: '2026-12-05',
    updated_at: '2026-12-05T10:00:00.123456+00:00',
    issued_by_color: 'red',
    bill_to_color: 'magenta',
    linked_jobs: [],
    ...overrides,
  }
}

const rows = [
  row({
    linked_jobs: [
      { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Wren Whitcombe' },
    ],
  }),
```

and in `src/features/invoices/pages/InvoiceList.test.tsx`, replace:

```tsx
  it('asks for the page of the URL query', () => {
    renderAt(`/invoices?q=home&status=${SENT_STATUS_ID}&void=1&sort=client&dir=asc&page=2`)
    expect(useInvoices).toHaveBeenLastCalledWith({
      ...DEFAULT_INVOICE_QUERY,
      search: 'home',
      statusIds: [SENT_STATUS_ID],
      showVoid: true,
      sortBy: 'client',
      sortDir: 'asc',
      page: 2,
    })
  })

  it('shows the number, date, bill-to with its kind, total in CAD, status and actions', () => {
    renderAt('/invoices')
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(within(first).getByText('Dec 1, 2026')).toBeInTheDocument()
    expect(within(first).getByText('Total Home Care')).toBeInTheDocument()
    expect(within(first).getByText('Company')).toBeInTheDocument()
    expect(within(first).getByText('$1,234.50')).toBeInTheDocument()
    expect(within(first).getByText('Paid')).toHaveClass('ant-tag-green')
    expect(within(first).getByText('actions for TT-20261201-01')).toBeInTheDocument()
    const second = screen.getByRole('row', { name: /TT-20261202-01/ })
    expect(within(second).getByText('Client')).toBeInTheDocument()
  })

  it('shows who bills (Bill From) and who is billed (Billed To) as company pills', () => {
    renderAt('/invoices')
    expect(screen.getByRole('columnheader', { name: /Bill From/ })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /Billed To/ })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(within(first).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    expect(within(first).getByText('Total Home Care')).toHaveClass('ant-tag-cyan')
    const second = screen.getByRole('row', { name: /TT-20261202-01/ })
    expect(within(second).getByText('Ellen Park')).not.toHaveClass('ant-tag')
  })

  it('links each cleaning job to its page, naming the client when a company is billed', () => {
    renderAt('/invoices')
    expect(screen.getByRole('columnheader', { name: /Cleaning Jobs/ })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(
      within(first).getByRole('link', { name: 'Nov 6, 2026 — Parker Thornbury' }),
    ).toHaveAttribute('href', '/cleaning-jobs/show/j1')
```

with:

```tsx
  it('asks for the page of the URL query', () => {
    renderAt(`/invoices?q=maids&status=${SENT_STATUS_ID}&void=1&sort=client&dir=asc&page=2`)
    expect(useInvoices).toHaveBeenLastCalledWith({
      ...DEFAULT_INVOICE_QUERY,
      search: 'maids',
      statusIds: [SENT_STATUS_ID],
      showVoid: true,
      sortBy: 'client',
      sortDir: 'asc',
      page: 2,
    })
  })

  it('shows the number, date, bill-to with its kind, total in CAD, status and actions', () => {
    renderAt('/invoices')
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(within(first).getByText('Dec 1, 2026')).toBeInTheDocument()
    expect(within(first).getByText('Maids in Pink')).toBeInTheDocument()
    expect(within(first).getByText('Company')).toBeInTheDocument()
    expect(within(first).getByText('$1,234.50')).toBeInTheDocument()
    expect(within(first).getByText('Paid')).toHaveClass('ant-tag-green')
    expect(within(first).getByText('actions for TT-20261201-01')).toBeInTheDocument()
    const second = screen.getByRole('row', { name: /TT-20261202-01/ })
    expect(within(second).getByText('Client')).toBeInTheDocument()
  })

  it('shows who bills (Bill From) and who is billed (Billed To) as company pills', () => {
    renderAt('/invoices')
    expect(screen.getByRole('columnheader', { name: /Bill From/ })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /Billed To/ })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(within(first).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    expect(within(first).getByText('Maids in Pink')).toHaveClass('ant-tag-magenta')
    const second = screen.getByRole('row', { name: /TT-20261202-01/ })
    expect(within(second).getByText('Ellen Park')).not.toHaveClass('ant-tag')
  })

  it('links each cleaning job to its page, naming the client when a company is billed', () => {
    renderAt('/invoices')
    expect(screen.getByRole('columnheader', { name: /Cleaning Jobs/ })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(
      within(first).getByRole('link', { name: 'Nov 6, 2026 — Wren Whitcombe' }),
    ).toHaveAttribute('href', '/cleaning-jobs/show/j1')
```

Edit `src/features/invoices/pages/InvoiceShow.test.tsx` — replace:

```tsx
  issuer: { name: 'The Tidy Team' },
  bill_to_company: { name: 'Total Home Care' },
  clients: null,
```

with:

```tsx
  issuer: { name: 'The Tidy Team' },
  bill_to_company: { name: 'Maids in Pink' },
  clients: null,
```

and in `src/features/invoices/pages/InvoiceShow.test.tsx`, replace:

```tsx
    expect(screen.getByText('Sent')).toBeInTheDocument()
    expect(screen.getByText('Total Home Care')).toBeInTheDocument()
    expect(screen.getByText('Company')).toBeInTheDocument()
```

with:

```tsx
    expect(screen.getByText('Sent')).toBeInTheDocument()
    expect(screen.getByText('Maids in Pink')).toBeInTheDocument()
    expect(screen.getByText('Company')).toBeInTheDocument()
```

Edit `src/features/invoices/utils/invoiceJobLabel.test.ts` — replace:

```ts
const JOB = { id: 'j1', schedule: '2026-12-01T03:00:00+00:00', client_name: 'Parker Thornbury' }

describe('formatJobDate', () => {
  it('shows the day of the job in the given time zone', () => {
    expect(formatJobDate(JOB.schedule, 'UTC')).toBe('Dec 1, 2026')
    expect(formatJobDate(JOB.schedule, 'America/Edmonton')).toBe('Nov 30, 2026')
  })
})

describe('invoiceJobLabel', () => {
  it('is the day alone, or the day and the client', () => {
    expect(invoiceJobLabel(JOB, 'UTC', false)).toBe('Dec 1, 2026')
    expect(invoiceJobLabel(JOB, 'UTC', true)).toBe('Dec 1, 2026 — Parker Thornbury')
  })
})
```

with:

```ts
const JOB = { id: 'j1', schedule: '2026-12-01T03:00:00+00:00', client_name: 'Wren Whitcombe' }

describe('formatJobDate', () => {
  it('shows the day of the job in the given time zone', () => {
    expect(formatJobDate(JOB.schedule, 'UTC')).toBe('Dec 1, 2026')
    expect(formatJobDate(JOB.schedule, 'America/Edmonton')).toBe('Nov 30, 2026')
  })
})

describe('invoiceJobLabel', () => {
  it('is the day alone, or the day and the client', () => {
    expect(invoiceJobLabel(JOB, 'UTC', false)).toBe('Dec 1, 2026')
    expect(invoiceJobLabel(JOB, 'UTC', true)).toBe('Dec 1, 2026 — Wren Whitcombe')
  })
})
```

Edit `src/features/invoices/components/InvoiceJobLinks.test.tsx` — replace:

```tsx
  it('names the client when asked (a company is billed)', () => {
    renderLinks([job(1, 'Parker Thornbury')], true)
    expect(screen.getByRole('link', { name: 'Dec 1, 2026 — Parker Thornbury' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j1',
    )
  })
```

with:

```tsx
  it('names the client when asked (a company is billed)', () => {
    renderLinks([job(1, 'Wren Whitcombe')], true)
    expect(screen.getByRole('link', { name: 'Dec 1, 2026 — Wren Whitcombe' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j1',
    )
  })
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm lint && pnpm typecheck
./node_modules/.bin/prettier --check \
  src/features/clients/pages/ClientList.test.tsx \
  src/features/cleaners/pages/CleanerList.test.tsx \
  src/features/cleaners/pages/CompanyCleanerCreate.test.tsx \
  src/features/cleaners/pages/CleanerEdit.test.tsx \
  src/features/cleaners/pages/CleanerCreate.test.tsx \
  src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx \
  src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx \
  src/features/cleaning-jobs/pages/CleaningJobList.test.tsx \
  src/shared/invoice-prefill/invoicePrefill.test.ts \
  src/features/invoices/components/InvoiceForm.test.tsx \
  src/features/invoices/api/fetchInvoices.test.ts \
  src/features/invoices/pages/InvoiceList.test.tsx \
  src/features/invoices/pages/InvoiceShow.test.tsx \
  src/features/invoices/utils/invoiceJobLabel.test.ts \
  src/features/invoices/components/InvoiceJobLinks.test.tsx
```

**Expect:** all Vitest suites pass without `.env.local`; ESLint, TypeScript and Prettier exit 0. **Otherwise stop and report.**

**Commit for Phase 3:** 3.

---

### Phase 4: architecture documentation and final verification

#### Step 7. Update `docs/architecture/0006-Local-Seed-Data.md`

Edit `docs/architecture/0006-Local-Seed-Data.md` — replace:

```md
`pnpm db:reset` loads everything a developer needs from 24 ordered files in `supabase/seeds/`, one
per table,
including 48 demo cleaning jobs for 10 clients built from an anonymised copy of the real schedule.
```

with:

```md
`pnpm db:reset` loads everything a developer needs from 24 ordered files in `supabase/seeds/`, one
per table,
including 44 demo cleaning jobs for 9 clients built from an anonymised copy of the real schedule.
```

and in `docs/architecture/0006-Local-Seed-Data.md`, replace:

```md
  9. `22_company_billing_details.sql`: each company's invoice email, GST rate, address and contact details: one company fully filled, two partly, one empty.
  10. `23_invoices.sql`: four demo invoices issued by The Tidy Team, one per status (T3C-B73). The Sent one, billed to Total Home Care, covers four Done jobs of Parker Thornbury (T3C-F81).
```

with:

```md
  9. `22_company_billing_details.sql`: each company's invoice email, GST rate, address and contact details: one company fully filled, one partly, one empty.
  10. `23_invoices.sql`: four demo invoices issued by The Tidy Team, one per status (T3C-B73). The Sent one, billed to Maids in Pink, covers two Done jobs of Wren Whitcombe (T3C-F81, T3C-S84).
```

and in `docs/architecture/0006-Local-Seed-Data.md`, replace:

```md
- `08_clients.sql` and `09_contacts.sql` hold all 12 clients and their 17 contacts; `10_cleaners.sql`
  and `11_company_cleaners.sql` hold the ten cleaners and their companies. Every client has at least
  one contact (Harbour Build Pty Ltd has three; Parker Bexley, Quinn Hartwell and Uma Hadley have
  two). Sam Newbie and Harbour Build are the roster clients; the other ten are the demo clients.
- `12_properties.sql` to `16_cleaning_feedbacks.sql` hold 36 properties and 48 jobs with their 79
  assignments, 48 cleaning types and 12 feedbacks, for the 10 demo clients (the demo held 239
  clients, 327 properties and 432 jobs before it was downsized on 2026-12-03). The kept clients cover every status (Booked, Confirmed, In
```

with:

```md
- `08_clients.sql` and `09_contacts.sql` hold all 11 clients and their 16 contacts; `10_cleaners.sql`
  and `11_company_cleaners.sql` hold the ten cleaners and their company (The Tidy Team). Every client has at least
  one contact (Harbour Build Pty Ltd has three; Parker Bexley, Quinn Hartwell and Uma Hadley have
  two). Sam Newbie and Harbour Build are the roster clients; the other nine are the demo clients (Total Home Care and its client Parker Thornbury were removed in T3C-S84).
- `12_properties.sql` to `16_cleaning_feedbacks.sql` hold 33 properties and 44 jobs with their 71
  assignments, 44 cleaning types and 11 feedbacks, for the 9 demo clients (the demo held 239
  clients, 327 properties and 432 jobs before it was downsized on 2026-12-03). The kept clients cover every status (Booked, Confirmed, In
```

and in `docs/architecture/0006-Local-Seed-Data.md`, replace:

```md
  dropdowns. Both still hold after the downsize to 12 clients.
```

with:

```md
  dropdowns. Both still hold after the downsize (now 11 clients, T3C-S84).
```

**Gate:**

```bash
./node_modules/.bin/prettier --write docs/architecture/0006-Local-Seed-Data.md
./node_modules/.bin/prettier --check docs/architecture/0006-Local-Seed-Data.md
```

**Expect:** formatted and clean.

**Commit for Phase 4:** 4.

#### Step 8. Full gate and zero-reference check

```bash
grep -rniE "total home care|total-home-care|totalhomecare|Parker Thornbury|b0000000-0000-0000-0000-000000000002|e1000000-0000-0000-0000-000000000023" supabase src e2e docs --exclude-dir=.auth || echo "zero references"
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm db:reset
pnpm test:all
```

**Expect:** `zero references`; Vitest passes without `.env.local`; `pnpm db:reset` finishes without error; `pnpm test:all` (lint, typecheck, vitest, pgTAP, Deno fn tests, Playwright e2e) exits 0. **Otherwise stop and report.**

## Rollback

- Before merge: switch back to the base branch, delete `feat/T3C-S84-Remove-Total-Home-Care`, and run `pnpm db:reset` to restore the four-company local seed.
- After merge: `git revert` the T3C-S84 commits (newest first) and run `pnpm db:reset`. Seeds are local-only, so UAT and production databases are unaffected.

## Conventional commits

Branch: `feat/T3C-S84-Remove-Total-Home-Care`
PR title: `chore(db): remove Total Home Care from local seeds`

1. `chore(db): remove Total Home Care from local seeds`
   - Stage:
     - `supabase/seeds/invoice_templates/total-home-care.html` (deleted)
     - `supabase/seeds/02_companies.sql`
     - `supabase/seeds/08_clients.sql`
     - `supabase/seeds/09_contacts.sql`
     - `supabase/seeds/11_company_cleaners.sql`
     - `supabase/seeds/12_properties.sql`
     - `supabase/seeds/13_cleaning_jobs.sql`
     - `supabase/seeds/14_cleaning_job_assignments.sql`
     - `supabase/seeds/15_cleaning_job_cleaning_types.sql`
     - `supabase/seeds/16_cleaning_feedbacks.sql`
     - `supabase/seeds/21_invoice_templates.sql`
     - `supabase/seeds/22_company_billing_details.sql`
     - `supabase/seeds/23_invoices.sql`
     - `supabase/tests/database/seed.test.sql`
     - `supabase/tests/database/companies_works_for_seed.test.sql`
     - `supabase/tests/database/color_motifs.test.sql`
     - `supabase/tests/database/seed_contacts.test.sql`
     - `supabase/tests/database/seed_cleaning_jobs.test.sql`
     - `supabase/tests/database/seed_cleaning_job_areas_items.test.sql`
     - `supabase/tests/database/invoice_templates_seed.test.sql`
     - `supabase/tests/database/company_billing_details_seed.test.sql`
   - Body: seeds and their pgTAP assertions land in one commit so `pnpm db:reset && pnpm test:db` stays green on every commit.
   - Footer: `Refs: T3C-S84`
2. `test(functions): replace Total Home Care in render-invoice tests`
   - Stage:
     - `supabase/functions/render-invoice/index.test.ts`
     - `supabase/functions/render-invoice/templates.test.ts`
     - `supabase/functions/render-invoice/view.test.ts`
   - Footer: `Refs: T3C-S84`
3. `test(web): replace Total Home Care in unit tests`
   - Stage:
     - `src/features/clients/pages/ClientList.test.tsx`
     - `src/features/cleaners/pages/CleanerList.test.tsx`
     - `src/features/cleaners/pages/CompanyCleanerCreate.test.tsx`
     - `src/features/cleaners/pages/CleanerEdit.test.tsx`
     - `src/features/cleaners/pages/CleanerCreate.test.tsx`
     - `src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx`
     - `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`
     - `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`
     - `src/shared/invoice-prefill/invoicePrefill.test.ts`
     - `src/features/invoices/components/InvoiceForm.test.tsx`
     - `src/features/invoices/api/fetchInvoices.test.ts`
     - `src/features/invoices/pages/InvoiceList.test.tsx`
     - `src/features/invoices/pages/InvoiceShow.test.tsx`
     - `src/features/invoices/utils/invoiceJobLabel.test.ts`
     - `src/features/invoices/components/InvoiceJobLinks.test.tsx`
   - Footer: `Refs: T3C-S84`
4. `docs(db): update local seed counts after Total Home Care removal`
   - Stage: `docs/architecture/0006-Local-Seed-Data.md`
   - Footer: `Refs: T3C-S84`
5. `docs(plans): add T3C-S84 remove Total Home Care plan`
   - Stage: `.claude/plans/T3C-S84-Remove-Total-Home-Care.md`
   - Footer: `Refs: T3C-S84`

Each agent commit ends with the `Co-Authored-By` line after the footer.
