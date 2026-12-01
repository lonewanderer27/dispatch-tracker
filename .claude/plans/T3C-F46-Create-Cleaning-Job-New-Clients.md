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

1. When the Client search finds nothing, the Client dropdown offers a **New client** item (footer). It is also always there, so a client can be enrolled with or without typed text.
2. Choosing it puts the form in *new client* mode. Any typed text is split at the first space into **First name** and **Last name**.
3. In new-client mode, the Client field becomes a **New client** section with **First name** and **Last name** (both required). Contact becomes **Contact number** (required). Saving (F48) uses the two names as both the client's name and the contact's name.
4. In new-client mode, Property becomes the **Property details** section: Property type, Square feet, Address line 1, Address line 2, City, Province / state, Postal code, Country code, Parking instructions.
5. A **Preview in Google Maps** button sits under the address inputs. It is disabled until Address line 1, City, Province / state, Postal code and Country code have values. It opens Google Maps in a new tab and does not submit the form.
6. A **Use an existing client** button leaves new-client mode and discards the new client, contact and property input.
7. *Added after the first version of this plan:* with an existing client chosen, the Contact and Property dropdowns each have a **New contact** / **New property** footer item. It opens a typed-in contact (First name, Last name, Contact number) or the Property details section, under the chosen client. **Pick an existing contact** / **Pick an existing property** returns to the picker.
8. *Added:* the new contact's First name and Last name are prefilled from the chosen client's name, split at the first space (the same split as enroll).

Out of scope: saving (T3C-F48), cleaner selection (T3C-F47), contact email, embedded maps, geocoding.

## Facts (verified 2026-12-01 against the merged F45 code, `c81ef27`)

This revision replaces the first plan, whose Facts did not match F45. The F45 code below was read before any edit.

1. `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx` (F45) uses **`useInfiniteSelect`** (`src/features/cleaning-jobs/useInfiniteSelect.ts`, which wraps `useInfiniteList`) for Client, Contact and Property. Company and Cleaning type on the page use `useSelect` from `@refinedev/antd`. Property types also use `useSelect`.
2. `src/features/cleaning-jobs/createJobForm.ts` (F45) exports `FIELD_COL` (used by the page and the component), `contactLabel` (name plus ` · phone` when present), `propertyLabel`, and `dependentFieldsToClear`.
3. `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx` calls `dependentFieldsToClear` from `onValuesChange`, and renders `<ClientContactPropertyFields form={form} companyId={companyId} />` inside a `<Row>`. Each field is a `<Col {...FIELD_COL}>`.
4. `CleaningJobCreate.test.tsx` (F45) mocks `@refinedev/antd` (`Create`, `useSelect`), `@refinedev/core` (`useList`, `useInfiniteList`) and `usePreferredTimeZone`. Its `useInfiniteList` mock returns `{ query: { data: { pages: [{ data }] }, hasNextPage, isFetchingNextPage, isFetching, fetchNextPage } }`.
5. `src/shared/maps/googleMapsUrl.ts` (F44) exports `googleMapsSearchUrl(address): string | null`.
6. Database: `clients (id, company_id, name)`, `contacts (client_id, first_name, last_name, contact_no)`, `properties (client_id, property_type_id, sqft, address_line_1, address_line_2, city, province_state, postal_code, country_code, parking_instructions)`, `property_types (id, name)`. `country_code` must match `^[A-Z]{2}$`.
7. The new-client section and the property fields are laid out with `Col` (no `Card`).
8. `Form.useWatch` without `preserve` reads only mounted fields (rc-field-form 2.7.1, `useWatch.js`). A field set by `setFieldsValue` before it mounts is invisible to it. Every new-client, new-contact and new-property watch therefore passes `preserve: true`.
9. antd `Select` takes `popupRender` (5.29). The footer items use it, not `dropdownRender`.

## Decisions already made (do not reopen)

- New-client mode is on while `new_client` is an object. New-contact mode is on while `new_contact` is an object and the client is not new. New-property mode is the same with `new_property`. Nothing else stores the mode.
- `new_contact` holds `{ first_name, last_name, contact_no }` under an existing client, and only `{ contact_no }` under a new client (then the contact is named after the client).
- Enrolling (`enroll`) splits the typed text at the first space. One word leaves the last name empty, and the required rule asks for it. Enroll also clears `new_contact` and `new_property`.
- **Use an existing client**, **Pick an existing contact** and **Pick an existing property** set their own value to `undefined` with `setFieldsValue`. That does not fire `onValuesChange`.
- Dropdown footer items keep focus in the search box: `onMouseDown` calls `preventDefault`, so the Select does not close before the click.
- Picking an existing client (`client_id` set) leaves new-client mode and drops the new contact and property (`dependentFieldsToClear`).
- A company change keeps the new-client input. Under an existing client it also drops a typed-in new contact and property, because they belong to the old company's client. The page passes the whole form (`form.getFieldsValue(true)`) to `dependentFieldsToClear(changed, current)` for this.
- A new contact's name is prefilled from the chosen client's label in the Client options (no extra fetch). If the chosen client is not in the loaded options, the name is blank.
- The property details block is one component, `NewPropertyFields`, used by the new-client section and the new-property section.
- Square feet is required and at least 0. Country code is upper-cased as typed and must be two letters.
- The preview opens `window.open(url, '_blank', 'noopener,noreferrer')`. The URL comes from `newPropertyMapUrl`, which uses `googleMapsSearchUrl` (F44).
- The first plan's `newClientFullName` helper was dropped: saving (F48) is its only user.
- The Preview test has a 15 s timeout. It types eight fields, and the default 5 s was exceeded when the full suite ran in parallel.

- An existing client's chosen property also gets a **Preview in Google Maps** button under its picker. It is disabled until a property is chosen. The link uses the property's address label (line 1, line 2, city, province / state), so the postal code and country are not in the link. Loading the full record would need another query.

**For F48 (saving):** an existing client with `new_contact` must create a contact (`client_id` = the chosen client), and one with `new_property` must create a property. A new client with `new_contact` uses only `contact_no`, named after the client.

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

### Step 1: form values and helpers (commit `c5cbf46`)

`src/features/cleaning-jobs/createJobForm.ts` keeps every F45 export and adds the new-client values (`NewClientValues`, `NewContactValues`, `NewPropertyValues`, and the three fields on `CleaningJobFormValues`), `splitClientSearch`, `newPropertyAddress`, and `newPropertyMapUrl`. `dependentFieldsToClear` is changed in step 6.

**Gate:** `pnpm exec vitest run src/features/cleaning-jobs/createJobForm.test.ts`
**Expect (at commit `c5cbf46`):** 1 file passed, 15 tests passed.

### Step 2: the enroll flow (commits `213f7ea`, `e9afa46`)

`213f7ea` adds the new-client branch of `ClientContactPropertyFields.tsx`, the enroll item and the Preview button. `e9afa46` fixes the mode switch (`preserve: true` on the watches, see Facts 8) and stops the enroll button losing its click (see Decisions).

### Step 3: the enroll tests (commit `2db31cb`)

`CleaningJobCreate.newClient.test.tsx` covers the enroll flow: the offer, the name split, a single word, country code, the Preview button, and returning to the existing-client fields.

### Step 4: this plan, first version (commit `e1acb1b`)

### Step 5: new contact and property under an existing client (commit `feat(web): add new contact and property under an existing client`)

Stage: `src/features/cleaning-jobs/createJobForm.ts`, `src/features/cleaning-jobs/createJobForm.test.ts`, `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`, `src/features/cleaning-jobs/components/NewPropertyFields.tsx` (new), `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx`, `src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx`. The test file is in the same commit because the old test expects the old button text, so the commit would be red without it.

What the commit does:
- `NewContactValues` gets optional `first_name` and `last_name`.
- `dependentFieldsToClear(changed, current)` also drops `new_contact` and `new_property` on a company change under an existing client (Decisions).
- `CleaningJobCreate.tsx` passes `form.getFieldsValue(true)` as `current`.
- `NewPropertyFields.tsx` holds the property details, used by both new-client and new-property.
- `ClientContactPropertyFields.tsx`:
  - a shared `ModeHeader` (title, muted line, neutral button with `SwapOutlined`). The top-level New client header keeps its divider;
  - an `addFooter(label, onAdd)` for `popupRender`, used by the Client (**New client**), Contact (**New contact**) and Property (**New property**) dropdowns;
  - **New contact** prefills the names from the chosen client (Decisions);
  - the Client footer replaces the earlier "Enroll new client" not-found button.
- `CleaningJobCreate.newClient.test.tsx` updated for the footer item and the new button texts, and gains a describe for a client that exists (contact and property add/return), with the 15 s timeout on the Preview test.

**Gate:** `pnpm exec prettier --check` on the touched files, then `pnpm exec vitest run src/features/cleaning-jobs`
**Expect:** 13 files passed, 115 tests passed.
**Gate:** `pnpm exec eslint src/features/cleaning-jobs && pnpm typecheck`
**Expect:** ESLint prints nothing, `tsc -b` exits 0.

### Step 6: full checks

```bash
pnpm lint && pnpm typecheck && pnpm test
```
**Expect:** ESLint clean, `tsc -b` exits 0, 40 files and 241 tests passed.

Do not run `prettier --write` on whole folders: `CleaningJobFilterBar.tsx` is not part of this ticket and is not Prettier-clean (pre-existing). Format only the touched files.

`.vitest/` at the repo root is a reporter output and is not committed.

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
5. `docs(plans): add the T3C-F46 plan` (`e1acb1b`)
   Stage: `.claude/plans/T3C-F46-Create-Cleaning-Job-New-Clients.md`
   Footer: `Refs: T3C-F46`, then the `Co-Authored-By` line.
6. `feat(web): add new contact and property under an existing client`
   Stage: the six files listed in Step 5. Code and its test are one commit because the test has to change with the button text.
   Body: `Adds New contact and New property items to the dropdowns of an existing client, and a New client item to the client dropdown. The property details move to NewPropertyFields.`
   Footer: `Refs: T3C-F46`, then the `Co-Authored-By` line.
7. `docs(plans): record new contact and property in the T3C-F46 plan`
   Stage: `.claude/plans/T3C-F46-Create-Cleaning-Job-New-Clients.md`
   Footer: `Refs: T3C-F46`, then the `Co-Authored-By` line.
