# T3C-B140-F141-S142-S143 Separate Qty & Hours on invoices and remove extra templates

> **For the implementer.** Follow the steps in order. Run every Gate command and compare with "Expect". On any mismatch, or when the code does not match the Facts, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked.

## Tickets

- **T3C-B140** (Backend — High): Support Separate Qty & Hrs (`invoice_templates`, `invoices`, `invoice_lines`, `price_invoice_lines`, `save_invoice`, `render-invoice`, and template removal migration `0110`).
- **T3C-F141** (Frontend — High): Support Separate Qty & Hrs (`InvoiceForm` column toggles + conditional Style picker, `InvoiceShow`, prefill from effective job hours, and unit/e2e tests).
- **T3C-S142** (Seed — High): Support Separate Qty & Hrs (`tidy-team-classic.html`, `tidy-team-to-maids-in-pink.html`, `23_invoices.sql`, `24_invoice_template_styles.sql`).
- **T3C-S143** (Seed — Medium): Remove other company invoice templates and extra Tidy Team variants, keeping only `tidy-team-classic` and `tidy-team-to-maids-in-pink`.

## Why

- Previously, `invoice_lines.quantity` served double duty as both `Qty` (for client invoices) and `Hours` (for company partner invoices such as The Tidy Team → Maids in Pink), `InvoiceForm` labeled the single input `Qty / Hours`, `render-invoice` mapped both `{{quantity}}` and `{{hours}}` to `line.quantity`, and `invoices.total_hours` summed `quantity` even on client invoices that never tracked hours.
- In operations, client invoices display `Qty` (`Amount = Qty × Rate`), whereas partner/company invoices such as The Tidy Team → Maids in Pink display `Hours` (`Amount = Hours × Rate` + `Total Manpower Hours`), and users also need an option in the UI to toggle `Qty`, `Hours`, or `Qty & Hours` on any invoice (defaulting from the selected template).
- Additionally, only two templates are needed in practice (`tidy-team-classic.html` for general/client invoices and `tidy-team-to-maids-in-pink.html` for Maids in Pink), and when only one template exists for the selected bill-to type (`Client` or `Company`), the `Style` dropdown in `InvoiceForm` should stay hidden.

## Facts (verified 2026-12-30)

1. Previous latest migration was `supabase/migrations/0108_cleaner_utilization_split_by_assigned.sql`; next free numbers are `0109` and `0110`.
2. `supabase/migrations/0089_invoice_line_details_and_tip.sql` added `invoices.total_hours`, `price_invoice_lines(p_lines, p_company_id, p_tip)`, and `save_invoice(..., p_tip)`.
3. `supabase/seeds/invoice_templates/` previously contained 7 HTML templates (`tidy-team-classic.html`, `tidy-team-modern.html`, `tidy-team-two-tone.html`, `tidy-team-bold-header.html`, `tidy-team-to-maids-in-pink.html`, `maids-in-pink.html`, `diamond-mip.html`), synced into `21_invoice_templates.sql` and `24_invoice_template_styles.sql`.
4. `supabase/functions/render-invoice/view.ts` and `index.ts` mapped `line.quantity` into both `quantity` and `hours` and summed `quantity` into `total_hours`.
5. `src/features/invoices/components/InvoiceForm.tsx` rendered a single `Qty / Hours` input (`lines[i].quantity`) and always rendered the `Style` `<Select>` dropdown regardless of template count.
6. `src/shared/invoice-prefill/invoicePrefill.ts` and job fetchers (`fetchDoneJobsForClient.ts`, `fetchPostDoneJobContext.ts`, `fetchInvoiceJobOptions.ts`, `CleaningJobShow.tsx`) did not carry cleaning job `effective_hours` into invoice line prefills.

## Decisions already made (do not reopen)

- **Separate `quantity` and `hours` columns (`T3C-B140`):** `invoice_lines.quantity` becomes nullable (`> 0` when set) and `invoice_lines.hours numeric(10, 2)` is added (`> 0` when set), with `invoice_lines_qty_or_hours_check` requiring at least one of the two.
- **Template defaults + per-invoice flags (`T3C-B140`):**
  - `invoice_templates` gains `default_show_qty boolean not null default true` and `default_show_hours boolean not null default false` (`default_show_qty or default_show_hours`), backfilled to `(true, false)` when `company_billed_to_id is null` and `(false, true)` when `company_billed_to_id is not null`.
  - `invoices` gains `show_qty boolean not null default true` and `show_hours boolean not null default false` (`show_qty or show_hours`), backfilled from each invoice's `invoice_template_id`.
- **Pricing & `total_hours` rules (`T3C-B140`):**
  - `price_invoice_lines` accepts `p_show_qty boolean default true, p_show_hours boolean default false` and rejects `(false, false)` (`22023`).
  - Line amount uses `quantity * unit_price` when `p_show_qty` is true (`Qty` only or `Qty & Hours`), and `hours * unit_price` when `p_show_qty` is false (`Hours` only).
  - `total_hours` sums `round(hours, 2)` when `p_show_hours` is true, else `0`.
  - `save_invoice` accepts optional `p_show_qty boolean default null, p_show_hours boolean default null`, falling back to the chosen template's defaults when `null`.
- **Only two templates kept (`T3C-S143`):** Remove `tidy-team-modern.html`, `tidy-team-two-tone.html`, `tidy-team-bold-header.html`, `maids-in-pink.html`, and `diamond-mip.html`. Keep only `tidy-team-classic.html` (`21000000-...-0001`) and `tidy-team-to-maids-in-pink.html` (`21000000-...-0005`). Migration `0110` removes unlocked, unreferenced template rows other than those two Tidy Team templates.
- **Mustache template & UI behavior (`T3C-F141`, `T3C-S142`):**
  - Both kept templates wrap `Qty` with `{{#show_qty}}...{{/show_qty}}` and `Hours` + `Total Manpower Hours` with `{{#show_hours}}...{{/show_hours}}`.
  - `InvoiceForm` displays a `Columns:` segmented radio group (`Qty` | `Hours` | `Qty & Hours`) above `Items`, initialized from the template defaults on Create (and updated when switching template/bill-to) while preserving saved `show_qty`/`show_hours` when opening an existing Draft on Edit.
  - `InvoiceForm` hides the `Style` `<Select>` dropdown whenever `availableTemplates.length <= 1` for the active bill-to target (`Client` or `Company`), keeping `variant` in a hidden `<Form.Item>`.
  - `InvoiceShow` displays `Total manpower hours` only when `invoice.show_hours` is true.
  - Job invoice prefill carries `hours` from `effective_hours` (latest `cleaning_jobs_hour_durations.new_hours` or `cleaning_jobs.hours`) while keeping `quantity: 1` and `unit_price: job.rate`.

## Out of scope

- Deleting locked or invoice-referenced template rows from hosted databases.
- Converting `cleaning_jobs.rate` from a total job rate to an hourly rate.
- Adding an in-app HTML template editor.

## Todo list (implemented steps)

### Phase 1 — Backend schema, RPCs, and cleanup (`T3C-B140`, `T3C-S143`)

- [x] **Todo 1 (`T3C-B140`):** Add `supabase/migrations/0109_invoice_separate_qty_and_hours.sql`:
  - Add `default_show_qty` / `default_show_hours` to `invoice_templates` and backfill by `company_billed_to_id`.
  - Add `show_qty` / `show_hours` to `invoices` and `hours` (nullable) + nullable `quantity` to `invoice_lines`, backfilling existing invoices, lines, and `total_hours` with user triggers temporarily disabled.
  - Update `price_invoice_lines` and `save_invoice` to validate and price separate `quantity` and `hours`.
- [x] **Todo 2 (`T3C-S143`):** Add `supabase/migrations/0110_remove_extra_invoice_templates.sql` to delete unlocked, unreferenced template rows other than The Tidy Team's `classic` (general and Maids in Pink) templates.
- [x] **Todo 3 (`T3C-B140`):** Update `supabase/functions/render-invoice/view.ts` and `index.ts` so `buildView`, `loadSaved`, and `loadDraft` pass `show_qty`, `show_hours`, `quantity`, `hours`, and `total_hours` accurately.
- [x] **Todo 4 (`T3C-B140`, `T3C-S143`):** Update `supabase/functions/render-invoice/view.test.ts`, `index.test.ts`, and `templates.test.ts`, and verify with Deno.
  - **Gate:** `/Users/lonewanderer27/.deno/bin/deno test --allow-env --allow-net --allow-read --node-modules-dir=none supabase/functions/`
  - **Expect:** All tests pass (0 failed).

### Phase 2 — Seeds, HTML templates, and pgTAP tests (`T3C-S142`, `T3C-S143`)

- [x] **Todo 5 (`T3C-S142`):** Update `supabase/seeds/invoice_templates/tidy-team-classic.html` and `tidy-team-to-maids-in-pink.html` with `{{#show_qty}}` and `{{#show_hours}}` sections for columns and `Total Manpower Hours`.
- [x] **Todo 6 (`T3C-S143`):** Delete `tidy-team-modern.html`, `tidy-team-two-tone.html`, `tidy-team-bold-header.html`, `maids-in-pink.html`, and `diamond-mip.html`, and update `supabase/seeds/21_invoice_templates.sql` and `supabase/seeds/24_invoice_template_styles.sql` so only The Tidy Team's `classic` (`0001`) and Maids in Pink (`0005`) templates remain with their `default_show_qty`/`default_show_hours` defaults.
- [x] **Todo 7 (`T3C-S142`):** Update `supabase/seeds/23_invoices.sql` to set `show_qty`, `show_hours`, `total_hours`, and per-line `quantity`/`hours` consistently for client vs Maids in Pink invoices.
- [x] **Todo 8 (`T3C-B140`, `T3C-S142`, `T3C-S143`):** Update `supabase/tests/database/invoices.test.sql`, `invoices_seed.test.sql`, and `invoice_templates_seed.test.sql`.
  - **Gate:** `pnpm db:reset && pnpm test:db`
  - **Expect:** `src/types/database.types.ts` regenerated cleanly; all 83 pgTAP files (1,400 tests) pass.

### Phase 3 — Frontend prefill, form controls, show page, and docs (`T3C-F141`, `T3C-S143`)

- [x] **Todo 9 (`T3C-F141`):** Update `src/shared/invoice-prefill/invoicePrefill.ts`, `src/shared/post-done-checks/postDoneTypes.ts`, `fetchPostDoneJobContext.ts`, `src/features/clients/api/fetchDoneJobsForClient.ts`, `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`, `src/features/invoices/api/fetchInvoiceJobOptions.ts`, and `src/features/invoices/utils/invoicePrefill.ts` to resolve and forward `effective_hours` (`hours`) from cleaning jobs and hour extensions.
- [x] **Todo 10 (`T3C-F141`):** Update `src/features/invoices/api/` (`fetchInvoice.ts`, `fetchIssuerTemplates.ts`, `renderInvoice.ts`, `saveInvoice.ts`) and `src/features/invoices/utils/` (`invoiceForm.ts`, `invoiceToFormValues.ts`) for `show_qty`, `show_hours`, `default_show_qty`, `default_show_hours`, `quantity`, and `hours`.
- [x] **Todo 11 (`T3C-F141`, `T3C-S143`):** Update `src/features/invoices/components/InvoiceForm.tsx` (separate `Qty` / `Hours` inputs, `Columns:` `Qty` | `Hours` | `Qty & Hours` radio buttons initialized from template defaults, and hiding the `Style` dropdown when `availableTemplates.length <= 1`) and `src/features/invoices/pages/InvoiceShow.tsx` (hide `Total manpower hours` when `!invoice.show_hours`).
- [x] **Todo 12 (`T3C-F141`, `T3C-S143`):** Update Vitest unit tests (`invoicePrefill`, `fetchPostDoneJobContext`, `fetchDoneJobsForClient`, `invoiceCreateUrl`, `CleaningJobList`, `CleaningJobShow`, `fetchInvoice`, `fetchInvoiceJobOptions`, `fetchIssuerTemplates`, `saveInvoice`, `invoiceForm`, `invoiceToFormValues`, `InvoiceForm`, `InvoiceCreate`, `InvoiceEdit`, `InvoiceShow`) and `e2e/invoices.spec.ts`.
  - **Gate:** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm test:e2e`
  - **Expect:** 0 lint errors, 0 typecheck errors, all 319 Vitest files pass without `.env.local`, and Playwright e2e passes.
- [x] **Todo 13 (`T3C-B140`, `T3C-F141`, `T3C-S142`, `T3C-S143`):** Update `AGENTS.md`, `docs/architecture/0006-Local-Seed-Data.md`, `docs/architecture/0018-Invoice-Templates.md`, `docs/architecture/0022-Invoices.md`, and `docs-site/src/content/docs/invoices/creating-invoices.md`.

## Rollback

- Drop `0110_remove_extra_invoice_templates.sql` and `0109_invoice_separate_qty_and_hours.sql` locally and run `pnpm db:reset` (on a hosted DB, restore from the pre-migration dump or write a forward migration copying `coalesce(quantity, hours)` back to `quantity` before dropping `hours`, `show_qty`, `show_hours`, `default_show_qty`, and `default_show_hours`).
- Revert the commits on the feature branch.

## Conventional commits

Branch: `feat/T3C-B140-F141-S142-S143-separate-qty-and-hours`
PR title: `feat(web,db): separate invoice Qty and Hours and prune templates`

1. `feat(db): separate qty and hours columns and pricing RPCs` (56/72)
   - `supabase/migrations/0109_invoice_separate_qty_and_hours.sql`
   - `src/types/database.types.ts`
   - Footer: `Refs: T3C-B140` / `Co-Authored-By: Gemini <noreply@google.com>`
2. `feat(db): remove unused non-classic invoice templates` (53/72)
   - `supabase/migrations/0110_remove_extra_invoice_templates.sql`
   - Footer: `Refs: T3C-S143` / `Co-Authored-By: Gemini <noreply@google.com>`
3. `feat(db): update invoice seeds and remove extra templates` (57/72)
   - `supabase/seeds/21_invoice_templates.sql`
   - `supabase/seeds/23_invoices.sql`
   - `supabase/seeds/24_invoice_template_styles.sql`
   - `supabase/seeds/invoice_templates/tidy-team-classic.html`
   - `supabase/seeds/invoice_templates/tidy-team-to-maids-in-pink.html`
   - Deleted: `tidy-team-modern.html`, `tidy-team-two-tone.html`, `tidy-team-bold-header.html`, `maids-in-pink.html`, `diamond-mip.html`
   - Footer: `Refs: T3C-S142, T3C-S143` / `Co-Authored-By: Gemini <noreply@google.com>`
4. `test(db): verify separate qty/hours and kept templates` (52/72)
   - `supabase/tests/database/invoices.test.sql`
   - `supabase/tests/database/invoices_seed.test.sql`
   - `supabase/tests/database/invoice_templates_seed.test.sql`
   - Footer: `Refs: T3C-B140, T3C-S142, T3C-S143` / `Co-Authored-By: Gemini <noreply@google.com>`
5. `feat(functions): support show_qty, show_hours and hours in render-invoice` (70/72)
   - `supabase/functions/render-invoice/index.ts`
   - `supabase/functions/render-invoice/view.ts`
   - Footer: `Refs: T3C-B140` / `Co-Authored-By: Gemini <noreply@google.com>`
6. `test(functions): test qty, hours, and kept templates in render-invoice` (67/72)
   - `supabase/functions/render-invoice/index.test.ts`
   - `supabase/functions/render-invoice/view.test.ts`
   - `supabase/functions/render-invoice/templates.test.ts`
   - Footer: `Refs: T3C-B140, T3C-S143` / `Co-Authored-By: Gemini <noreply@google.com>`
7. `feat(web): prefill effective job hours into invoice lines` (57/72)
   - `src/shared/invoice-prefill/invoicePrefill.ts`
   - `src/shared/post-done-checks/postDoneTypes.ts`
   - `src/shared/post-done-checks/fetchPostDoneJobContext.ts`
   - `src/features/clients/api/fetchDoneJobsForClient.ts`
   - `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`
   - `src/features/invoices/api/fetchInvoiceJobOptions.ts`
   - `src/features/invoices/utils/invoicePrefill.ts`
   - Footer: `Refs: T3C-F141` / `Co-Authored-By: Gemini <noreply@google.com>`
8. `feat(web): separate Qty/Hours controls and conditional style picker` (67/72)
   - `src/features/invoices/api/fetchInvoice.ts`
   - `src/features/invoices/api/fetchIssuerTemplates.ts`
   - `src/features/invoices/api/renderInvoice.ts`
   - `src/features/invoices/api/saveInvoice.ts`
   - `src/features/invoices/utils/invoiceForm.ts`
   - `src/features/invoices/utils/invoiceToFormValues.ts`
   - `src/features/invoices/components/InvoiceForm.tsx`
   - `src/features/invoices/pages/InvoiceShow.tsx`
   - Footer: `Refs: T3C-F141, T3C-S143` / `Co-Authored-By: Gemini <noreply@google.com>`
9. `test(web): update invoice and prefill tests for separate Qty and Hours` (70/72)
   - `src/shared/invoice-prefill/invoicePrefill.test.ts`
   - `src/shared/post-done-checks/fetchPostDoneJobContext.test.ts`
   - `src/features/clients/api/fetchDoneJobsForClient.test.ts`
   - `src/features/cleaning-jobs/utils/invoiceCreateUrl.test.ts`
   - `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`
   - `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`
   - `src/features/invoices/api/fetchInvoice.test.ts`
   - `src/features/invoices/api/fetchInvoiceJobOptions.test.ts`
   - `src/features/invoices/api/fetchIssuerTemplates.test.ts`
   - `src/features/invoices/api/saveInvoice.test.ts`
   - `src/features/invoices/utils/invoiceForm.test.ts`
   - `src/features/invoices/utils/invoicePrefill.test.ts`
   - `src/features/invoices/utils/invoiceToFormValues.test.ts`
   - `src/features/invoices/components/InvoiceForm.test.tsx`
   - `src/features/invoices/pages/InvoiceCreate.test.tsx`
   - `src/features/invoices/pages/InvoiceEdit.test.tsx`
   - `src/features/invoices/pages/InvoiceShow.test.tsx`
   - Footer: `Refs: T3C-F141, T3C-S143` / `Co-Authored-By: Gemini <noreply@google.com>`
10. `test(e2e): verify Qty/Hours toggles and hidden single-template style picker` (72/72)
    - `e2e/invoices.spec.ts`
    - Footer: `Refs: T3C-F141, T3C-S143` / `Co-Authored-By: Gemini <noreply@google.com>`
11. `docs(invoices): document separate Qty/Hours and kept templates` (57/72)
    - `AGENTS.md`
    - `docs/architecture/0006-Local-Seed-Data.md`
    - `docs/architecture/0018-Invoice-Templates.md`
    - `docs/architecture/0022-Invoices.md`
    - `docs-site/src/content/docs/invoices/creating-invoices.md`
    - Footer: `Refs: T3C-B140, T3C-F141, T3C-S142, T3C-S143` / `Co-Authored-By: Gemini <noreply@google.com>`
12. `docs(plans): add T3C-B140-F141-S142-S143 plan` (46/72)
    - `.agents/plans/T3C-B140-F141-S142-S143-Separate-Qty-And-Hours-And-Remove-Extra-Templates.md`
    - Footer: `Refs: T3C-B140, T3C-F141, T3C-S142, T3C-S143` / `Co-Authored-By: Gemini <noreply@google.com>`
