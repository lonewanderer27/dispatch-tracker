# T3C-B63 Company billing details table, and the move of invoice email and GST rate

> **Status: IMPLEMENTED** on `feat/T3C-B63-S64-F65-Company-Billing-Details`.
> This plan follows the story's three phases. It records what was built, where it differs from the
> story text, and the gates each phase passed. A reviewer can check it against the commits listed under
> **Commits**.

## User story

| Story ID | Feature | Sub-Feature             | Priority | Status      | Pre-requisites | Story Points |
| -------- | ------- | ----------------------- | -------- | ----------- | -------------- | ------------ |
| T3C-B63  | Backend | Company Billing Details | Highest  | In Progress | None           | TBD          |

As a developer, I want a `company_billing_details` table that holds each company's invoice email, GST rate,
address and contact details, so that when we bill a company (including a subcontractor), its billing details are
in one place.

- One row per company: `company_id` is the primary key and a foreign key to `companies.id` (cascade delete). A
  trigger creates an empty row for every new company.
- Columns moved from `companies`: `invoice_email` (if set, not blank) and `gst_percent` (`numeric(5,2)`, 0 to 100
  if set). `companies` no longer has them.
- New optional columns: the address (`address_line_1`, `address_line_2`, `city`, `province_state`, `postal_code`,
  `country_code`, two uppercase letters if set), `email`, `contact_no` (max 50 characters), `messenger_link`,
  `whatsapp`.
- Every company, existing and new, has exactly one billing row.
- Existing `invoice_email` and `gst_percent` values are unchanged after the move.
- The new table has RLS, explicit grants, `has_permission` policies and its own `app_permissions` rows. A pgTAP
  test shows a User cannot write and an Admin can.
- Invoice template placeholders (`{{invoice_email}}`, `{{gst_percent}}`) render the same output as before.
- The existing `02_companies.sql` values move to a new seed file so `db:reset` stays green.
- `pnpm test:all` passes at every commit.
- Phases: (1) add the table, RLS and trigger; (2) move the two columns, update seeds, tests, invoice code and types;
  (3) document in `docs/architecture/0020-Company-Billing-Details.md` and revise 0018.
- Out of scope: UI for the new fields, address and contact seed data (T3C-S64), changes to `contacts` or `properties`.

## Why

- `companies` holds only `id`, `name`, `color_motif`, `works_for_company_id`, `invoice_email` and `gst_percent`. A
  subcontractor company can be billed, but there is nowhere to keep its billing address or how to reach it.
- `contacts` and `properties` belong to a client (`client_id not null`), and a company is not a client. Putting
  company rows in them would weaken their constraints.
- A side table keeps `companies` small. Invoice email and GST rate describe how a company bills, so they belong
  with the other billing details.

## Facts (verified 2026-12-07, against `main`)

1. `main` ends at `supabase/migrations/0067_assign_subcontractor_company.sql`. This work uses `0068` to `0072`.
2. `supabase/migrations/0054_company_invoice_details.sql` added `companies.invoice_email` and `companies.gst_percent`,
   both nullable, with the constraints `companies_invoice_email_not_blank` and `companies_gst_percent_range`.
3. `supabase/migrations/0019_properties.sql` is the table pattern: RLS, `revoke`/`grant`, one policy per action
   calling `has_permission`, and three `app_permissions` rows (Admin, User, Super Admin).
4. `supabase/tests/database/rbac.test.sql` fails when a public table has no `app_permissions` row for a role.
5. `supabase/seeds/02_companies.sql` on `main` sets `invoice_email` and `gst_percent` for four companies with fixed
   ids (`b0000000-0000-0000-0000-00000000000N`).
6. The invoice placeholders in `supabase/seeds/21_invoice_templates.sql` are text, not column references, so they
   were not changed.
7. On `main`, no application code reads `invoice_email` or `gst_percent`, except generated types and four test
   fixtures typed as `Tables<'companies'>`.

## Decisions (these supersede the story text where they differ)

- **Table:** `public.company_billing_details`, one row per company, `company_id` the primary key.
- **Contact fields live on `companies`, not on the billing row.** The story lists `email`, `contact_no`,
  `messenger_link` and `whatsapp` under the billing table. The owner moved them to `companies`, because they
  describe the company rather than its billing. Phase 2 does the move (`0070`). **The story text must be
  updated to match.**
- **Required rules are enforced by the save RPC and the form, not by the table.** The story says every new column
  is optional. The owner's later rule is that the billing and address fields are required, except address line 2,
  and that the company email is required (contact number, messenger link and WhatsApp stay optional). The table
  keeps every column nullable: the rows that already exist are created empty, so a `NOT NULL` would fail on them.
  The rule is checked in `save_company_billing_details` (`0071`) and `save_company` (`0072`). **The story text must
  be updated to match.**
- **Text is trimmed, and blank optional text is stored as null.** Non-blank checks on the table stay as they are.
- **Access:** RLS on, grants and four `has_permission` policies, resource `company_billing_details`. Admin and
  Super Admin read and write; User reads.
- **Trigger:** `companies_create_billing_details` (`after insert on companies`, `security definer`,
  `search_path = ''`) inserts an empty row with `on conflict do nothing`.
- **The move** (`0069`): checks that every company has a billing row, copies `invoice_email` and `gst_percent`,
  then drops both columns from `companies`. The contact columns are moved the same way in `0070`.
- **No format checks** on email, URL or phone (the story says "if set, not blank" and the owner did not ask for
  more).

## Phases

### Phase 1. The table, RLS and trigger

- Migration `supabase/migrations/0068_company_billing_details.sql`: the table with every column, the trigger, the
  backfill of existing companies, RLS, grants, four policies and three `app_permissions` rows.
- pgTAP `supabase/tests/database/company_billing_details.test.sql`: 23 assertions (the table and its key, one
  row per company, an empty new row, RLS, anon denied, Admin write, User read and no write, constraints, cascade
  delete).
- Types regenerated with `pnpm db:reset`.

**Gate:** `pnpm db:reset && pnpm exec supabase test db` **Expect:** `Result: PASS`, with
`company_billing_details.test.sql` reporting 23 tests ok. `pnpm exec tsc -b` **Expect:** no errors.

### Phase 2. Move the invoice email and GST rate, and the contact fields

- Migration `0069_move_invoice_details_to_billing_details.sql`: the move described above.
- Migration `0070_company_contact_details.sql`: adds `email`, `contact_no`, `messenger_link` and `whatsapp` to
  `companies` with the same not-blank and length rules, copies the values from the billing row, and drops those
  columns from the billing row.
- Seeds: `02_companies.sql` keeps the four companies and drops the invoice values; `22_company_billing_details.sql`
  (new, listed in `seed.sql_paths`) sets the invoice email and GST rate.
- Tests: `company_invoice_details.test.sql` is deleted (its checks moved to the billing test);
  `company_billing_details.test.sql` tests the contact limits on `companies`; `company_billing_details_seed.test.sql`
  (new) checks that the seeded companies have a billing row, and `invoice_templates_seed.test.sql` reads the billing
  row.
- The four company test fixtures lose `invoice_email` and `gst_percent` and gain the four contact columns.
- Types regenerated.

**Gate:** `pnpm db:reset && pnpm exec supabase test db` **Expect:** `Result: PASS`. `pnpm exec tsc -b` **Expect:**
no errors. `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/companies` **Expect:** all
pass.

### Phase 2b. The save RPC (needed by the frontend, T3C-F65)

- Migration `0071_save_company_billing_details.sql`: sets the address and billing columns of one company. Required
  fields are checked, each with its own message. `security invoker`, permission checked first.
- Migration `0072_save_company.sql`: writes the company and its contact details, calls
  `save_company_billing_details`, and calls `assign_subcontractor_company` when a list is given. One transaction.
- pgTAP `supabase/tests/database/save_company.test.sql`: 21 assertions (create and edit, trimmed and blank text,
  required fields, the subcontractor link, the rollback of a failed call, and User refusals).

**Gate:** `pnpm db:reset && pnpm exec supabase test db` **Expect:** `Result: PASS`, with `save_company.test.sql`
reporting 21 tests ok.

### Phase 3. Document

- `docs/architecture/0020-Company-Billing-Details.md` (new): the decision, the table split, the required rules, the
  save path and the consequences.
- `docs/architecture/0018-Invoice-Templates.md`: the placeholders `{{gst_percent}}` and `{{invoice_email}}` point at
  `company_billing_details`.
- `docs/architecture/0006-Local-Seed-Data.md` and `AGENTS.md`: the new seed and the decision.

**Gate:** `./node_modules/.bin/prettier --check` on those four files **Expect:** all formatted.

## Out of scope

- Invoice rendering (the placeholders are not filled by any code yet).
- The seed values for the address and contact fields (T3C-S64, which has its own plan).
- The screens (T3C-F65, which has its own plan).

## Open items

- **Update the story text** to match the decisions above (contact fields on `companies`, required rules).
- **"`pnpm test:all` passes at every commit"** is not met as written. Per commit, the database suite, typecheck and
  the affected vitest files were run; the full vitest suite is not reliable yet (timeouts under load), so it was not
  used as a per-commit gate.

## Rollback

- `0070` to `0072` are not safely reversible without a copy-back of the contact columns from `companies` to
  `company_billing_details`, and the save RPCs would need dropping first.
- `0069` needs a copy-back of `invoice_email` and `gst_percent` from `company_billing_details` to `companies`, the
  same way as the rollback in the earlier draft of this plan.
- Take a dump of the hosted `companies` table before merging to `main` (see [0015](../../docs/architecture/0015-UAT-Deployment.md)).

## Commits

Branch `feat/T3C-B63-S64-F65-Company-Billing-Details`, from `main`, oldest first:

1. `8d1b788` feat(db): add the company_billing_details table (phase 1)
2. `bd4c0db` feat(db): move invoice email and GST rate to billing details (phase 2)
3. `8223009` feat(db): add save_company, the one RPC the company forms call (phase 2b)
4. `f32b2b5` feat(db): seed company addresses and contact details (S64)
5. `7c7bcea` test(db): cover the company billing details seed (S64)
6. `6d572fc` refactor(web): move the contact display to shared (F65)
7. `f21d00d` feat(web): show company billing details in the companies list (F65)
8. `2c9acff` feat(web): add contact and billing fields to company forms (F65)
9. `f8185cf` docs(agents): record the company billing details decision (phase 3)

Then the plan commit. Each commit ends with `Refs:` and the `Co-Authored-By` line.
