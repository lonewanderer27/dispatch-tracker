# T3C-F65 Company billing details on the Companies screens

> **Status: IMPLEMENTED (2026-12-07), committed on `feat/T3C-B63-S64-F65-Company-Billing-Details`.**
> This plan records what was built for the story below, so a reviewer can check it. The backend it depends on
> (the `save_company` RPCs and the contact columns on `companies`) is planned in
> [T3C-B63](T3C-B63-Company-Billing-Details.md), phases 2 and 2b.

## User story

| Story ID | Feature  | Sub-Feature             | Priority | Status      | Pre-requisites                                                  | Story Points |
| -------- | -------- | ----------------------- | -------- | ----------- | --------------------------------------------------------------- | ------------ |
| T3C-F65  | Frontend | Company Billing Details | High     | In Progress | T3C-B63 (the table and the save RPC), T3C-S64 (the seed values) | TBD          |

As operations, I should be able to see a company's billing details in the Company list (Email, Invoice, Address,
Contact, GST Percent). The Create and Edit Company screens must also show and fill those details, and the
required ones must be filled before a company can be saved.

## Why

- `company_billing_details` (T3C-B63) holds how a company is billed and reached, but no screen showed it.
- The first version put every field in the same column and saved in three separate calls. A failed middle
  call could leave a company half saved, so the save now goes through one RPC (`save_company`).
- The list and the forms show the same contact display as Cleaning Jobs, so a company and a person read
  the same way.
- Contact details (email, contact number, messenger link, WhatsApp) describe the company, not its billing,
  so they moved to `companies` during this work. The billing table keeps the invoice and address fields only.

## Facts (verified 2026-12-07)

1. `src/features/companies/pages/CompanyList.tsx` loads companies with `useTable` and
   `meta: { select: '*, company_billing_details(*)' }`. Its columns are Name, Subcontractor, Email, Invoice,
   Address, Contact, GST Percent, Actions.
2. The contact display is `src/shared/contact/ContactMethods.tsx`. Cleaning Jobs (`CleaningJobList.tsx`) and
   the Company list both use it. It shows "No contact details" when there is no value.
3. The Create and Edit pages are `src/features/companies/pages/CompanyCreate.tsx` and `CompanyEdit.tsx`.
   Both build their fields from `src/features/companies/components/CompanyContactFields.tsx` (company columns,
   top-level names) and `BillingDetailsFields.tsx` (billing and address, nested under
   `company_billing_details`).
4. `src/features/companies/api/saveCompany.ts` is the only write path for the forms. It calls
   `client.rpc('save_company', …)` once. The Edit page sends the subcontractor list only when it changed.
5. The shared form helpers are `src/features/companies/utils/billingForm.ts` (`toBillingInput`) and
   `src/features/companies/utils/contactForm.ts` (`toContactInput`). Both trim text and turn a blank field
   into null.
6. The address summary for the list is `src/features/companies/utils/billingAddress.ts`
   (`billingAddressSummary`). It joins the set parts with commas and returns null when none is set.
7. Cleaning Jobs and Companies share `src/shared/contact/` (`ContactMethods.tsx`, `contactMethodList.ts`).
   The helper is named `contactMethodList` because `ContactMethods` and `contactMethods` differ only by case,
   and macOS resolves that import to the wrong file.
8. The backend RPCs: `save_company_billing_details` (migration `0071`) and `save_company` (`0072`). Both are
   `security invoker`, check `has_permission` first, and raise a plain-English error with a SQLSTATE
   (`42501` permission, `22004` required or missing, `23503` missing row, `23514` rule).
9. The contact columns `email`, `contact_no`, `messenger_link` and `whatsapp` are on `companies`
   (`0070`). `company_billing_details` no longer has them.

## Decisions (already made, do not reopen)

- **One RPC for a save.** The forms call only `save_company`, which writes the company, calls
  `save_company_billing_details`, and calls `assign_subcontractor_company` when a list is given. A plpgsql
  function is one transaction, so a refused step leaves nothing saved. Because the Create and Edit pages
  call only that RPC, the app never calls `save_company_billing_details` directly.
- **Required in the form and in the RPC, not in the table.** The rows that exist are created empty, so a
  database `NOT NULL` would fail on them. The required list is: company email, invoice email, GST percent,
  address line 1, city, province or state, postal code and country code. Optional: address line 2, contact
  number, messenger link, WhatsApp.
- **Layout: sections, not tabs or collapse.** Company (Name, Color, Works for, Sub-contractors on Edit),
  then Contact, then Billing, then Address. Collapse and tabs are not used, because a field that is not
  mounted is missing from the form values and the save would clear it.
- **Columns follow the screen width.** One column on a phone, two from tablet width, and four across on
  wide screens (1200 px and up) for the short fields. Without this the inputs stretched across the page.
- **Email is in the Contact section.** It sits there, not under Billing, so it is not confused with the
  invoice email.
- **Empty contact shows the text.** `ContactMethods` shows "No contact details" for a company or a
  person with no contact method. The same component serves Cleaning Jobs, so that list shows it too.
- **Create also gets billing and contact fields.** A new company is saved with its details in one call.
  Subcontractors are picked on Edit only: a new company has none.

## Out of scope

- A plan for the backend migrations (`0070` to `0072`). They are covered by the pgTAP suites listed in the
  steps, but not by a plan file.
- Invoice rendering (T3C-S32 and [0018](../../docs/architecture/0018-Invoice-Templates.md)).
- Seed values for the required fields of Diamond MIP and Maids in Pink (see the steps).
- E2E tests for these screens.

## Steps

Each step was done and then checked with the gate named under it. Commands are run from the repo root.

### 1. Company list columns

- Add the Email, Invoice, Address, Contact and GST Percent columns to `CompanyList.tsx`. Use
  `billingAddressSummary` for the address (rendered through `AddressLink`, so it opens Google Maps) and
  `ContactMethods` for the contact.
- Show "Not set" for an empty email, invoice email or GST percent.
- Move `ContactMethods`, `contactMethodList` and their tests from `src/features/cleaning-jobs/` to
  `src/shared/contact/`, and update the imports in `CleaningJobList.tsx`.

**Gate:** `pnpm exec vitest run src/features/companies src/shared/contact` **Expect:** all pass.

### 2. Create and Edit forms

- Add `BillingDetailsFields.tsx` and `CompanyContactFields.tsx`, placed on both pages.
- Make the Edit page's `useForm` load `meta: { select: '*, company_billing_details(*)' }`, so the billing
  row comes with the company.
- Replace the three-call save with one `saveCompany` call in both `CompanyCreate.tsx` and `CompanyEdit.tsx`.
- Show the database message on refusal as "The company was not saved: <reason>", and stay on the page.

**Gate:** `pnpm exec vitest run src/features/companies` **Expect:** all pass.

### 3. Backend the frontend depends on

- `0070_company_contact_details.sql`: add the four contact columns to `companies`, copy the values from the
  billing row, then drop them from `company_billing_details`.
- `0071_save_company_billing_details.sql`: the address and billing RPC, with the required checks.
- `0072_save_company.sql`: the one RPC the forms call.
- `supabase/seeds/22_company_billing_details.sql`: billing values to the billing row, contact values to the
  companies row.
- Regenerate `src/types/database.types.ts` with `pnpm db:reset` (it is generated, never hand-edited).

**Gate:** `pnpm db:reset && pnpm exec supabase test db` **Expect:** `Result: PASS`, with
`save_company.test.sql` (21 tests), `company_billing_details.test.sql` and
`company_billing_details_seed.test.sql` all reported `ok`.

### 4. Layout

- Group the billing fields into Billing and Address, and the contact fields into Contact.
- Pair short fields in a grid of `xs={24} md={12} xl={6}`, so four sit across on wide screens.
- Remove the "Optional. Used on invoices." note.

**Gate:** lint clean on the changed files (`pnpm exec eslint <files>`). A visual check on a wide and a narrow
screen is still wanted, because the grid was checked from the code, not a screenshot.

### 5. Documentation

- Update `docs/architecture/0020-Company-Billing-Details.md`: the table and column split, the required rules,
  and the save path through `save_company`.

**Gate:** `./node_modules/.bin/prettier --check docs/architecture/0020-Company-Billing-Details.md` **Expect:**
passes.

### 6. Full gate

**Gate:** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`
**Expect:** no lint errors, no type errors, all tests pass. **Result at the time of writing:** lint 0 errors
(1 warning in `CleaningJobFilterBar.tsx`, not touched), typecheck clean, pgTAP `Result: PASS`, company and contact
tests pass. **Full vitest is not reliably green.** Across four full runs the failing set changed each time
(from 1 to 30 tests), and every failure is a 5 to 20 second timeout or an antd pointer-events error, in Cleaning Jobs
and Cleaners pages as well as Companies. Each failing file passes when run on its own (for example
`CleaningJobCreate.test.tsx` and `CleaningJobList.test.tsx`: 56/56). With three workers the run had 3 failures.
This is load-sensitive timing in the existing suite; it is not fixed by this change, and the suite needs a
timeout or worker review before it can be used as a hard gate.

## Open items

- **Required fields missing in seed data.** Diamond MIP and Maids in Pink have no company email and no address,
  so their Edit page shows the required messages until someone fills them. Fill them in the seed if the demo
  should show complete companies.
- **Visual check.** The four-across layout is unverified in a browser.
- **Story text.** The F65 story has no description in Jira. The story text above is written from the owner's request.

## Rollback

- Frontend: revert `src/features/companies/` and `src/shared/contact/`, and move `ContactMethods` back to
  `src/features/cleaning-jobs/`.
- Backend: see the plan for `0069`. `0070` to `0072` are not safely reversible without a copy-back of the
  contact columns from `companies` to `company_billing_details`.

## Conventional commits

Branch `feat/T3C-B63-S64-F65-Company-Billing-Details`, from `main`. The frontend commits, oldest first:
`6d572fc` refactor(web): move the contact display to shared,
`f21d00d` feat(web): show company billing details in the companies list,
`2c9acff` feat(web): add contact and billing fields to company forms (the form tests are in the same commit,
because they pass only against these forms).
Each ends with `Refs: T3C-F65` (and the other tickets it touches) and the `Co-Authored-By` line.
