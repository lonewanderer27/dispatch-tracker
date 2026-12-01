# T3C-F46 Create Cleaning Job screen for new clients

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Stage explicit paths only.

> **Branching for the Create Cleaning Job tickets: one ticket, one branch, one PR, in order F45 → F46 → F47 → F48.** Each branch is cut from `main` after the previous ticket's PR is merged.
> **This plan REQUIRES two earlier plans to be done first:**
> 1. **T3C-F45** (`.claude/plans/T3C-F45-Create-Cleaning-Job-Existing-Clients.md`): creates the screen this plan extends.
> 2. **T3C-F44** (`.claude/plans/T3C-F44-Property-Address-Maps-Link.md`): creates `src/shared/maps/googleMapsUrl.ts`, used by the "Preview in Google Maps" button.
>
> Step 0 checks both. If either check fails, **stop and report**; do not write the missing files yourself.

## Why

Source: ticket T3C-F46, Cleaning Jobs, "Create Screen (New Clients)", High, depends on T3C-F45.

> As operations, I want to enroll a new client (first and last name, saved as both the client and its contact) while creating a cleaning job and check the property's location on a map, so I can confirm the address is correct before saving.

1. When the Client search finds nothing, the dropdown offers **Enroll new client "<typed name>"**.
2. Choosing it puts the form in *new client* mode. The typed text is split at the first space into **First name** and **Last name**.
3. In new-client mode, the Client field becomes **First name** and **Last name** (both required). Contact becomes **Contact number** (required). The saved client name and contact name are the same two names (saved by T3C-F48).
4. In new-client mode, Property becomes the **Property details** fields: Property type, Square feet, Address line 1, Address line 2, City, Province / state, Postal code, Country code, Parking instructions.
5. A **Preview in Google Maps** button sits under the address inputs. It is disabled until Address line 1, City, Province / state, Postal code and Country code have values. It opens Google Maps in a new tab and does not submit the form.
6. A **Choose an existing client instead** button leaves new-client mode and discards the new client, contact and property input.

Out of scope: saving (T3C-F48), cleaner selection (T3C-F47), contact email, embedded maps, geocoding.

## Facts (verified 2026-12-01 against the merged F45 code, `c81ef27`)

This revision replaces the first plan, whose Facts did not match F45. The F45 code below was read before any edit.

1. `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx` (F45) uses **`useInfiniteSelect`** (`src/features/cleaning-jobs/useInfiniteSelect.ts`, which wraps `useInfiniteList`) for Client, Contact and Property. Company and Cleaning type on the page use `useSelect` from `@refinedev/antd`. Property types (new here) also use `useSelect`.
2. `src/features/cleaning-jobs/createJobForm.ts` (F45) exports `FIELD_COL` (used by the page and the component), `contactLabel` (name plus ` · phone` when present), `propertyLabel`, and `dependentFieldsToClear` (company → client, contact, property; client → contact, property).
3. `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx` calls `dependentFieldsToClear` from `onValuesChange`, and renders `<ClientContactPropertyFields form={form} companyId={companyId} />` inside a `<Row>`. Each field is a `<Col {...FIELD_COL}>`.
4. `CleaningJobCreate.test.tsx` (F45) mocks `@refinedev/antd` (`Create`, `useSelect`), `@refinedev/core` (`useList`, `useInfiniteList`) and `usePreferredTimeZone`. Its `useInfiniteList` mock returns `{ query: { data: { pages: [{ data }] }, hasNextPage, isFetchingNextPage, isFetching, fetchNextPage } }`.
5. `src/shared/maps/googleMapsUrl.ts` (F44) exports `googleMapsSearchUrl(address): string | null`.
6. Database: `clients (id, company_id, name)`, `contacts (client_id, first_name, last_name, contact_no)`, `properties (client_id, property_type_id, sqft, address_line_1, address_line_2, city, province_state, postal_code, country_code, parking_instructions)`, `property_types (id, name)`. `country_code` must match `^[A-Z]{2}$`.
7. `src/shared/ui/Card.tsx` is not used by this ticket. The new-client section is laid out with `Col` (no card).
8. `Form.useWatch` without `preserve` reads only mounted fields (rc-field-form 2.7.1, `useWatch.js`). Fields set by `setFieldsValue` before they mount are invisible to it.

## Decisions already made (do not reopen)

- New-client mode is on while the form value `new_client` is an object. It is not stored anywhere else.
- `new_client`, `new_contact` and `new_property` are read with `Form.useWatch(name, { form, preserve: true })` (see Facts 8).
- Enrolling splits the typed text at the first space (`splitClientSearch`). One word leaves the last name empty, and the required rule asks for it.
- The enroll button in the not-found dropdown calls `preventDefault` on `mousedown`, so focus stays in the search box and the Select does not close before the click.
- **Choose an existing client instead** clears `new_client`, `new_contact` and `new_property` (via `setFieldsValue`, which does not fire `onValuesChange`).
- Picking an existing client (`client_id` set) leaves new-client mode (`dependentFieldsToClear`). A new company keeps the new-client input (only existing-client picks are cleared).
- Square feet is required and at least 0. Country code is upper-cased as typed (`normalize`) and must be two letters.
- The preview opens `window.open(url, '_blank', 'noopener,noreferrer')`. The URL comes from `newPropertyMapUrl`, which uses `googleMapsSearchUrl` (F44).
- The address text is built in database order (line 1, line 2, city, province / state, postal code, country code), blank parts skipped, joined with `, `.
- The first plan's `newClientFullName` helper was dropped: saving (F48) is the only user, so it belongs with that ticket.
- No change to `CleaningJobCreate.tsx`.

**Open question (does not block):** should an existing-client property also get a preview button? Not in this ticket.

## Out of scope

- Saving to the database, cleaner selection, contact email, embedded or interactive maps, geocoding, any migration, e2e tests.

## Steps

### Step 0: check the earlier plans are done

```bash
git log main --oneline --grep="Refs: T3C-F45" | wc -l
test -f src/features/cleaning-jobs/pages/CleaningJobCreate.tsx && test -f src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx && test -f src/features/cleaning-jobs/createJobForm.ts && echo "F45 ok"
test -f src/shared/maps/googleMapsUrl.ts && echo "F44 ok"
pnpm exec vitest run src/features/cleaning-jobs src/shared/maps
```

**Expect:** the count is `1` or more, `F45 ok` and `F44 ok` are printed, and all files pass. Otherwise **stop and report**.

### Step 1: form values and helpers (commit 1)

`src/features/cleaning-jobs/createJobForm.ts` keeps every F45 export and adds:

- interfaces `NewClientValues`, `NewContactValues`, `NewPropertyValues`, and the three fields on `CleaningJobFormValues` (`new_client`, `new_contact`, `new_property`);
- `splitClientSearch(text)`, `newPropertyAddress(property)`, `newPropertyMapUrl(property)` (null until the five required parts are filled);
- `dependentFieldsToClear`: company → client, contact, property; client → contact, property, `new_client`, `new_contact`, `new_property`.

`src/features/cleaning-jobs/createJobForm.test.ts` keeps the F45 label and clear tests (updated for the new keys) and adds tests for the split, the address, and the map URL. Full text is in the commit: `git show c5cbf46`.

**Gate:** `pnpm exec vitest run src/features/cleaning-jobs/createJobForm.test.ts`
**Expect:** 1 file passed, 15 tests passed.

### Step 2: the new-client fields (commit 2)

`src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx` keeps the three `useInfiniteSelect` pickers exactly as in F45, and adds:

- `isNewClient = newClient !== undefined`, from `Form.useWatch('new_client', { form, preserve: true })`;
- the Client `Select` gets `onSearch` and `onOpenChange` wrappers that keep the typed text (`clientSearchText`), and `notFoundContent` = an **Enroll new client "<text>"** button when there is typed text;
- `enroll()`: `setFieldsValue({ new_client: splitClientSearch(text), client_id, contact_id, property_id: undefined })`, then clears the typed text;
- `leaveNewClient()`: `setFieldsValue({ new_client, new_contact, new_property: undefined })`;
- when `isNewClient`, the component renders the New client header and first/last name, Contact number, Property details (property type from `useSelect('property_types')`, sqft, address lines, city, province / state, postal code, country code), the Preview button, and parking instructions, each as a `Col`.

Commit 2 is `213f7ea`. The mode-switch fix (Step 2a) is commit `e9afa46`:

- **Step 2a (fix):** `Form.useWatch(..., { form, preserve: true })` for `new_client` and `new_property`. Without it the mode never switched (Facts 8).
- **Step 2a (fix):** the not-found button calls `preventDefault` on `mousedown` (see Decisions).

**Gate:** `pnpm exec prettier --write` on the touched files, then `pnpm exec vitest run src/features/cleaning-jobs`
**Expect:** all 12 F45 files still pass (105 tests).
**Gate:** `pnpm exec eslint src/features/cleaning-jobs && pnpm typecheck`
**Expect:** ESLint prints nothing, `tsc -b` exits 0.

### Step 3: the new-client page test (commit 3)

`src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx` uses the F45 mocks, with `clients: []` so any search finds nothing, and adds `property_types` options. It covers: offering enroll; the name split and the new-client fields; a single-word name; the country code upper-casing; the preview being disabled and then opening the map; and **Choose an existing client instead** restoring the pickers. Full text is in commit `2db31cb`.

**Gate:** `pnpm exec vitest run src/features/cleaning-jobs`
**Expect:** 13 files passed, 111 tests passed (105 F45 + 6 new).

### Step 4: full checks

```bash
pnpm lint && pnpm typecheck && pnpm test
```
**Expect:** ESLint clean, `tsc -b` exits 0, 40 files and 237 tests passed.

`pnpm exec prettier --check src/features/cleaning-jobs` reports `CleaningJobFilterBar.tsx`, which this ticket does not touch (pre-existing). Leave it alone per AGENTS.md.

## Rollback

Code only, no migration. Revert the commits of this plan (`git revert`), or delete the unpushed branch and cut it again from `main`.

## Conventional commits

Own branch: `feat/T3C-F46-Create-Cleaning-Job-New-Clients`, cut from `main` after T3C-F45 is merged. One PR for this ticket.

1. `feat(web): add new client fields to the create job form helpers` (`c5cbf46`)
   Stage: `src/features/cleaning-jobs/createJobForm.ts`, `src/features/cleaning-jobs/createJobForm.test.ts`
   Footer: `Refs: T3C-F46`, then `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`
2. `feat(web): enroll a new client from the create cleaning job screen` (`213f7ea`)
   Stage: `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx`
   Footer: `Refs: T3C-F46`, then the `Co-Authored-By` line.
3. `fix(web): read new client mode from the form store` (`e9afa46`)
   Stage: `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx`
   Footer: `Refs: T3C-F46`, then the `Co-Authored-By` line.
4. `test(web): cover enrolling a new client on the create job screen` (`2db31cb`)
   Stage: `src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx`
   Footer: `Refs: T3C-F46`, then the `Co-Authored-By` line.
5. `docs(plans): add the T3C-F46 plan`
   Stage: `.claude/plans/T3C-F46-Create-Cleaning-Job-New-Clients.md`
   Footer: `Refs: T3C-F46`, then the `Co-Authored-By` line.

Commit 2 keeps `CleaningJobCreate.test.tsx` (F45) green. Commit 3 fixes the mode switch before the test lands in commit 4.
