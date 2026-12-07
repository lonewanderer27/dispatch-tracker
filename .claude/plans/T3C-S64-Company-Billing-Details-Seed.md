# T3C-S64 Seed the company billing and contact details

> **Status: IMPLEMENTED** on `feat/T3C-B63-S64-F65-Company-Billing-Details`.
> It follows the seed story. Its commits are listed under **Commits**.

## User story

| Story ID | Feature | Sub-Feature             | Priority | Status      | Pre-requisites                                                                    | Story Points |
| -------- | ------- | ----------------------- | -------- | ----------- | --------------------------------------------------------------------------------- | ------------ |
| T3C-S64  | Seed    | Company Billing Details | High     | In Progress | T3C-B63 (the table, the billing row trigger and `22_company_billing_details.sql`) | TBD          |

As a developer, I want the local seed data to fill `company_billing_details` for the existing companies, so that I can
see and test billing details without typing them in.

Seed file `supabase/seeds/22_company_billing_details.sql` gives each seeded company its address, its email, its contact
number, its messenger link and its WhatsApp value.

## Why

- T3C-B63 adds the billing table and the contact columns, and seeds only the invoice email and GST rate. Nothing
  exercises the address or contact columns locally.
- The demo needs one company with everything filled, some with part of it, and one with none, because the optional
  columns can be empty.
- This plan changes seed data and its tests only: no schema, no code.

## Facts (verified 2026-12-07)

1. T3C-B63 is merged on this branch: `supabase/migrations/0068` (the table), `0069` and `0070` (the move, and the
   contact columns on `companies`), and `supabase/seeds/22_company_billing_details.sql` exist.
2. The four seeded companies have fixed ids: The Tidy Team `b0000000-0000-0000-0000-000000000001`, Total Home Care
   `...0002`, Maids in Pink `...0003`, Diamond MIP `...0004`. `supabase/tests/database/seed.test.sql` asserts exactly
   these four names, so no company is added or renamed.
3. The address columns (`address_line_1`, `address_line_2`, `city`, `province_state`, `postal_code`, `country_code`)
   and the invoice fields (`invoice_email`, `gst_percent`) are on `company_billing_details`.
4. The contact columns (`email`, `contact_no`, `messenger_link`, `whatsapp`) are on `companies`. This is the decision
   the owner made after the B63 story was written; the B63 story text still lists them under the billing table.
5. Other seeds are Canadian and invented (`supabase/seeds/12_properties.sql`), and phone numbers use the reserved
   555-01xx range.

## Decisions (already made)

- **Fill by company**, all values invented:
  - **The Tidy Team: fully filled.** Every address column, the company email, contact number, messenger link and
    WhatsApp.
  - **Total Home Care: address and email.** The address columns (not address line 2) and the company email. Contact
    number, messenger link and WhatsApp are empty.
  - **Maids in Pink: contact methods only.** Contact number, messenger link and WhatsApp. No address, no email.
  - **Diamond MIP: empty.** Only the invoice email and GST rate (from T3C-B63). Every other column is empty.
- `whatsapp` is a phone number in E.164 form (`+17805550201`). `messenger_link` is a URL. The database does not check
  either.
- Phone numbers use the 555-01xx range, emails use `.example`, and no address is real.
- The seed stays one upsert per table. Re-running it resets every value it sets.
- The invoice emails and GST rates stay exactly as T3C-B63 left them.

## Out of scope

- Schema changes, UI, and adding or renaming companies.
- Changing the seeded invoice emails or GST rates.
- Seeding hosted data (seeds are local only).

## Steps

### 1. Seed the address and contact values

- `supabase/seeds/22_company_billing_details.sql`: the upsert on `company_billing_details` sets the invoice email, GST
  rate and address columns for the four companies. Then an `update` on `companies` sets the email, contact number,
  messenger link and WhatsApp, using a `values` list keyed by company id.

**Gate:** `pnpm db:reset` **Expect:** it finishes without error. A constraint error means a value broke a rule from the
B63 plan (for example a country code that is not two uppercase letters): stop and fix the value.

### 2. Test that the seed fills each path

- `supabase/tests/database/company_billing_details_seed.test.sql` (9 assertions): the B63 checks (every company has a
  billing row; the invoice email and GST rate are set for the four companies), plus one check per company that its
  address and contact values match the path it is meant to show.

**Gate:** `pnpm exec supabase test db` **Expect:** `Result: PASS`, with `company_billing_details_seed.test.sql`
reporting 9 tests ok, and `seed.test.sql` still seeing exactly four companies.

### 3. Document

- `docs/architecture/0006-Local-Seed-Data.md`: the `22_company_billing_details.sql` entry describes the address and
  contact values and the four paths.

**Gate:** `./node_modules/.bin/prettier --check docs/architecture/0006-Local-Seed-Data.md` **Expect:** formatted.

## Open items

- **Required fields in the seed.** Diamond MIP and Maids in Pink have no company email and no address. The Company
  form requires both, so editing either company shows the required messages until they are filled. Fill them in the
  seed if the demo should show complete companies.
- **The story text** should say the contact columns are on `companies`, not on the billing table.

## Rollback

Revert the seed, the seed test and the 0006 doc, then `pnpm db:reset`. Seeds are local only.

## Commits

1. `f32b2b5` feat(db): seed company addresses and contact details
2. `7c7bcea` test(db): cover the company billing details seed

Each commit ends with `Refs: T3C-S64` and the `Co-Authored-By` line.
