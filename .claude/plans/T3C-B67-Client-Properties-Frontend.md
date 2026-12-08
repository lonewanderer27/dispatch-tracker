# T3C-B67 Show, add, edit and delete a client's properties

> **Status: PARTLY IMPLEMENTED (2026-12-08), not committed.** Branch `feat/T3C-B66-B67-Client-Properties`. Steps 0 to 12 are done; the Edit Client and Create Client layouts changed afterwards at the owner's request (see the Implementation record). Commits and the PR are not done.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. The code below was written against the repo as read on the plan date and has **not been run**: a type error or a failing test in it is a mismatch, so stop and report it.

## Why

Sprint sheet row T3C-B67 (Frontend, Client Properties, High):

- A new **Properties** column on the Clients list shows each property's one-line address (from `get_client_properties`).
- The property fields of the "new property" mode of Create Cleaning Job become one reusable component, and Create Cleaning Job uses it.
- The Edit Client page gets a Properties section: a dropdown of the client's properties (the first returned is selected), the shared fields for the chosen property, an **Update** button that is enabled only after a change, plus **Add property** and **Delete property**.

It depends on T3C-B66 (`.claude/plans/T3C-B66-Client-Properties-Backend.md`), which adds the four functions this plan calls.

## Facts (verified 2026-12-08)

1. Branch is `main`. T3C-B66 must be merged first: `supabase/migrations/0074_client_property_rpcs.sql` exists and `src/types/database.types.ts` contains `get_client_properties`. If not, **stop and report**.
2. The Cleaning Jobs list shows an address with `AddressLink` (`src/shared/maps/AddressLink.tsx`, already shared, props `{ address }`; it shows "No address" when blank). The text comes from the database function `get_complete_address_for_property_id` (T3C-B66 Fact 5). `get_client_properties` returns the same text in `summary_address`. **Reuse `AddressLink`; do not write another address component.**
3. The "new property" fields live in `src/features/cleaning-jobs/components/NewPropertyFields.tsx` (renders `Col`s for the form path `new_property.*`, a "Preview in Google Maps" button, and reads `FIELD_COL`, `newPropertyMapUrl` and `NewPropertyValues` from `src/features/cleaning-jobs/utils/createJobForm.ts`). It is used twice in `src/features/cleaning-jobs/components/JobPropertyFields.tsx` (new-client mode and new-property mode). A feature may not import another feature, so Clients cannot use it where it is.
4. `src/features/cleaning-jobs/utils/createJobForm.ts` defines `NewPropertyValues` (the 9 fields: `property_type_id, sqft, address_line_1, address_line_2, city, province_state, postal_code, country_code, parking_instructions`), `newPropertyAddress` and `newPropertyMapUrl`. `createJobForm.test.ts` tests the last two and `createJobPayload.ts` uses `NewPropertyValues`, so those three names must keep working.
5. `src/features/clients/pages/ClientEdit.tsx` is a Refine `Edit` with one `Form` (company, name, preferred cleaners); its header Save button submits only that form. `src/features/clients/pages/ClientList.tsx` calls `useTable` with `meta.select` for companies and preferred cleaners and renders `Table.Column`s; `ClientList.test.tsx` mocks `@refinedev/antd`.
6. A User cannot open the Edit Client page: `src/app/providers/accessControlProvider.ts` lists `clients` in `ADMIN_WRITE_ONLY`, which hides the edit route. So the page needs **no read-only mode**; the database still refuses a User.
7. Data access pattern: one function per file in `api/`, taking `client: AppSupabaseClient` first and throwing `new Error(error.message)` (copy `src/features/clients/api/saveClient.ts`). Hooks that call the API use `useQuery` from `@tanstack/react-query` and import `supabase` from `@/shared/supabase` (copy `src/features/cleaning-jobs/hooks/useCompleteAddress.ts`).
8. **Tests must not need `.env.local`.** `src/shared/supabase.ts` throws at import time without it. Any test that reaches a module importing it must mock that module (`vi.mock('@/shared/supabase', ...)` or mock the hook or page).
9. The e2e spec `e2e/clients.spec.ts` edits a client and clicks `page.getByRole('button', { name: /save/i })`. **No new button or text on the Edit Client page may contain the word "save".** (This plan uses "Update", "Create property", "Add property", "Delete property", "Cancel".) Playwright matches names as case-insensitive substrings.
10. The generated type of a function parameter that has a default is optional but not `null`-able, so the API wrappers pass `undefined` for an empty optional value (T3C-B66 Fact 9). A generated `returns table` column is typed non-null, so `ClientProperty` (Step 4) re-types the nullable columns, the same way `ClientFeedback` does in `src/types/db.ts`.
11. Seeded properties mostly have no `sqft` (`supabase/seeds/12_properties.sql`). The Edit Client page must therefore **not** require square feet, or most seeded properties could not be updated. Create Cleaning Job keeps requiring it.
12. Prettier style: no semicolons, single quotes, 100 columns. `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm format:check` are the gates (`package.json`).
13. `git status` at plan time shows `M deno.lock`, `M package.json`, untracked plans and `e2e/demo/`. Not part of this work: leave them and never stage them.

## Decisions already made (do not reopen)

- **Shared home**: `src/shared/property/` holds `propertyForm.ts` (the `PropertyValues` type, `propertyAddress`, `propertyMapUrl`, `hasPropertyChanges`, `PROPERTY_FIELD_COL`) and `PropertyFields.tsx` (the fields). `NewPropertyFields.tsx` is deleted. `createJobForm.ts` keeps exporting `NewPropertyValues`, `newPropertyAddress` and `newPropertyMapUrl` as aliases of the shared ones, so no other cleaning-jobs file or test changes.
- **`PropertyFields` props**: `namePath` (where the values sit in the form: `['new_property']` in Create Cleaning Job, `[]` on the Edit Client page; pass a stable array, not an inline literal) and `requireSqft` (default `true`; the Edit Client page passes `false`).
- **The dropdown and the labels use `summary_address`** (the same text as the Cleaning Jobs list). `propertyLabel` in `createJobForm.ts` stays where it is.
- **The Clients list loads the properties of the whole page in one call** (`get_client_properties` with the ten or so client ids), not one call per row. It uses `useQuery`, key `['client-properties', ...ids]`.
- **Edit Client Properties section is its own `Form`** under the client form, with its own buttons. The client's Save button does not touch properties and the property buttons do not touch the client.
- **Selection is kept in the URL** (ADR 0014): `?property=<id>` selects a property, `?property=new` is add mode, no param means the first property returned. A reload or Back keeps it.
- **Update sends every field** (the function replaces all editable fields). The Update button is disabled until a field differs from the saved value (`hasPropertyChanges`).
- **Add** is a button beside the dropdown. It opens the empty fields with **Create property** and **Cancel**. After a create the new property is selected.
- **Delete** is a confirm popover on a **Delete property** button. When the database refuses (the property has cleaning jobs) its message is shown and nothing changes. After a delete the first remaining property is selected.
- **Unsaved edits** are never lost silently: changing property, starting Add or pressing Cancel while the form has changes opens a "Discard your changes?" confirmation.
- **After every successful change** the `['client-properties']` queries are invalidated, which refreshes the Edit Client page and the Clients list.
- **No Playwright test** is added (the lean suite budget, ADR 0012).

### Open question (does not block)

1. Should one lean e2e journey (add, update, delete a property) be added later? It would be one test in `e2e/clients.spec.ts`.

## Out of scope

- The four database functions (T3C-B66).
- Moving a property to another client; bulk actions; a property creation order.
- Changing `propertyLabel`, the Cleaning Jobs list, or `CleaningJobEdit.tsx`.
- Playwright specs.

## Steps

Working directory for every command: the repo root (`dispatch-tracker`).

### Step 0. Branch and baseline

```bash
git status --short && git switch -c feat/T3C-B67-Client-Properties-Frontend && ls supabase/migrations/0074_client_property_rpcs.sql && grep -c "get_client_properties" src/types/database.types.ts && pnpm test
```

**Gate:** `git branch --show-current`
**Expect:** `feat/T3C-B67-Client-Properties-Frontend`; the `ls` lists the migration; the `grep` count is `1` or more; `pnpm test` passes. `git status --short` may list only the files in Fact 13. Anything else: stop and report. (If T3C-B66 is not merged yet but its branch exists, branch from it instead and say so in the PR.)

## Phase A. The shared property fields

### Step 1. Create the shared helpers and their test

Create `src/shared/property/propertyForm.ts`:

```ts
import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'

/** The property fields of a form. Every field starts empty. */
export interface PropertyValues {
  property_type_id?: string
  sqft?: number
  address_line_1?: string
  address_line_2?: string
  city?: string
  province_state?: string
  postal_code?: string
  country_code?: string
  parking_instructions?: string
}

/** Column span for each field: three across from lg, two from md, one below. */
export const PROPERTY_FIELD_COL = { xs: 24, md: 12, lg: 8 } as const

/** The address on one line, in the order the database builds it. Blank parts are skipped. */
export function propertyAddress(property: PropertyValues | undefined): string {
  if (!property) return ''
  return [
    property.address_line_1,
    property.address_line_2,
    property.city,
    property.province_state,
    property.postal_code,
    property.country_code,
  ]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(', ')
}

/**
 * The Google Maps link for the address, or null until it is complete: address line 1, city,
 * province / state, postal code and country code must all have a value.
 */
export function propertyMapUrl(property: PropertyValues | undefined): string | null {
  const complete = [
    property?.address_line_1,
    property?.city,
    property?.province_state,
    property?.postal_code,
    property?.country_code,
  ].every((part) => (part?.trim() ?? '') !== '')
  return complete ? googleMapsSearchUrl(propertyAddress(property)) : null
}

const COMPARED_FIELDS: (keyof PropertyValues)[] = [
  'property_type_id',
  'sqft',
  'address_line_1',
  'address_line_2',
  'city',
  'province_state',
  'postal_code',
  'country_code',
  'parking_instructions',
]

/**
 * True when `current` differs from `initial` in any field. A missing value and an empty one count
 * as the same. `current` is undefined before the form has any values.
 */
export function hasPropertyChanges(
  initial: PropertyValues,
  current: PropertyValues | undefined,
): boolean {
  if (!current) return false
  return COMPARED_FIELDS.some(
    (field) => String(initial[field] ?? '') !== String(current[field] ?? ''),
  )
}
```

Create `src/shared/property/propertyForm.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { hasPropertyChanges, propertyAddress, propertyMapUrl } from '@/shared/property/propertyForm'

const complete = {
  address_line_1: '1 Main St',
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0N3',
  country_code: 'CA',
}

describe('propertyAddress', () => {
  it('joins the parts in database order and skips blank ones', () => {
    expect(propertyAddress({ ...complete, address_line_2: ' ' })).toBe(
      '1 Main St, Edmonton, AB, T5J 0N3, CA',
    )
  })

  it('is empty when nothing is typed', () => {
    expect(propertyAddress(undefined)).toBe('')
    expect(propertyAddress({})).toBe('')
  })
})

describe('propertyMapUrl', () => {
  it('builds a Google Maps link once the address is complete', () => {
    expect(propertyMapUrl(complete)).toBe(
      'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
    )
  })

  it('is null while a required address part is missing or blank', () => {
    expect(propertyMapUrl(undefined)).toBeNull()
    expect(propertyMapUrl({ ...complete, city: '  ' })).toBeNull()
    expect(propertyMapUrl({ ...complete, country_code: undefined })).toBeNull()
  })
})

describe('hasPropertyChanges', () => {
  const saved = { ...complete, sqft: 1200, address_line_2: undefined }

  it('is false before the form has values and when nothing differs', () => {
    expect(hasPropertyChanges(saved, undefined)).toBe(false)
    expect(hasPropertyChanges(saved, { ...saved })).toBe(false)
  })

  it('treats a missing value and an empty one as the same', () => {
    expect(hasPropertyChanges(saved, { ...saved, address_line_2: '' })).toBe(false)
  })

  it('is true when any field differs', () => {
    expect(hasPropertyChanges(saved, { ...saved, city: 'Calgary' })).toBe(true)
    expect(hasPropertyChanges(saved, { ...saved, sqft: undefined })).toBe(true)
  })
})
```

**Gate:** `pnpm exec vitest run src/shared/property/propertyForm.test.ts`
**Expect:** all tests pass.

### Step 2. Create the shared fields component and its test

Create `src/shared/property/PropertyFields.tsx`:

```tsx
import { EnvironmentOutlined } from '@ant-design/icons'
import { useSelect } from '@refinedev/antd'
import { Button, Col, Form, Input, InputNumber, Select, Typography } from 'antd'
import {
  PROPERTY_FIELD_COL,
  propertyMapUrl,
  type PropertyValues,
} from '@/shared/property/propertyForm'
import type { Tables } from '@/types/db'

interface Props {
  /**
   * Where the property values sit in the form: ['new_property'] when the property is one part of a
   * bigger form, [] when the whole form is the property. Pass a stable array (a module constant),
   * because the fields watch this path.
   */
  namePath: (string | number)[]
  /** Square feet is required by default. The Edit Client page turns it off. */
  requireSqft?: boolean
}

/**
 * The property fields (type, square feet, address, country, parking) with a "Preview in Google Maps"
 * button. Renders grid columns, so it goes inside a Row.
 */
export function PropertyFields({ namePath, requireSqft = true }: Props) {
  // preserve: the fields are set before they mount, so read the whole store.
  const property = Form.useWatch<PropertyValues | undefined>(namePath, { preserve: true })
  const mapUrl = propertyMapUrl(property)
  const { selectProps: propertyTypeSelectProps } = useSelect<Tables<'property_types'>>({
    resource: 'property_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  const name = (field: keyof PropertyValues) => [...namePath, field]

  return (
    <>
      <Col {...PROPERTY_FIELD_COL}>
        <Form.Item
          label="Property type"
          name={name('property_type_id')}
          rules={[{ required: true, message: 'Choose the property type' }]}
        >
          <Select {...propertyTypeSelectProps} placeholder="Property type" />
        </Form.Item>
      </Col>
      <Col {...PROPERTY_FIELD_COL}>
        <Form.Item
          label="Square feet"
          name={name('sqft')}
          rules={[
            {
              required: requireSqft,
              type: 'number',
              min: 1,
              max: 1000000,
              message: 'Enter square feet from 1 to 1,000,000',
            },
          ]}
        >
          <InputNumber min={1} max={1000000} style={{ width: '100%' }} />
        </Form.Item>
      </Col>
      <Col {...PROPERTY_FIELD_COL}>
        <Form.Item
          label="Address line 1"
          name={name('address_line_1')}
          rules={[
            { required: true, whitespace: true, message: 'Address line 1 is required' },
            { max: 200, message: 'Keep it under 200 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col {...PROPERTY_FIELD_COL}>
        <Form.Item
          label="Address line 2"
          name={name('address_line_2')}
          rules={[{ max: 200, message: 'Keep it under 200 characters' }]}
        >
          <Input placeholder="Optional" />
        </Form.Item>
      </Col>
      <Col {...PROPERTY_FIELD_COL}>
        <Form.Item
          label="City"
          name={name('city')}
          rules={[
            { required: true, whitespace: true, message: 'City is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col {...PROPERTY_FIELD_COL}>
        <Form.Item
          label="Province / state"
          name={name('province_state')}
          rules={[
            { required: true, whitespace: true, message: 'Province or state is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col {...PROPERTY_FIELD_COL}>
        <Form.Item
          label="Postal code"
          name={name('postal_code')}
          rules={[
            { required: true, whitespace: true, message: 'Postal code is required' },
            { max: 20, message: 'Keep it under 20 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col {...PROPERTY_FIELD_COL}>
        <Form.Item
          label="Country code"
          name={name('country_code')}
          normalize={(value: string | undefined) => value?.toUpperCase()}
          extra="Two letters, for example CA."
          rules={[
            { required: true, message: 'Country code is required' },
            { pattern: /^[A-Z]{2}$/, message: 'Use the 2 letter country code, for example CA' },
          ]}
        >
          <Input maxLength={2} />
        </Form.Item>
      </Col>
      <Col span={24}>
        <Form.Item>
          <Button
            icon={<EnvironmentOutlined />}
            disabled={!mapUrl}
            onClick={() => {
              if (mapUrl) window.open(mapUrl, '_blank', 'noopener,noreferrer')
            }}
          >
            Preview in Google Maps
          </Button>
          {/* Visible text, not a tooltip: a disabled button cannot be reached by keyboard. */}
          {mapUrl ? null : (
            <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0' }}>
              Fill in the address to preview.
            </Typography.Paragraph>
          )}
        </Form.Item>
      </Col>
      <Col span={24}>
        <Form.Item
          label="Parking instructions"
          name={name('parking_instructions')}
          rules={[{ max: 1000, message: 'Keep it under 1000 characters' }]}
        >
          <Input.TextArea rows={2} placeholder="Optional" />
        </Form.Item>
      </Col>
    </>
  )
}
```

Create `src/shared/property/PropertyFields.test.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import { Form } from 'antd'
import { describe, expect, it, vi } from 'vitest'
import { PropertyFields } from '@/shared/property/PropertyFields'

vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({ selectProps: { options: [{ value: 't1', label: 'House' }] } }),
}))

const WHOLE_FORM: (string | number)[] = []
const NESTED: (string | number)[] = ['new_property']

const complete = {
  address_line_1: '1 Main St',
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0N3',
  country_code: 'CA',
}

describe('PropertyFields', () => {
  it('shows every field, and the map preview is off until the address is complete', () => {
    render(
      <Form>
        <PropertyFields namePath={WHOLE_FORM} />
      </Form>,
    )
    for (const label of ['Property type', 'Square feet', 'Address line 1', 'City', 'Postal code']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: /Preview in Google Maps/ })).toBeDisabled()
  })

  it('reads the values at the path it is given', async () => {
    render(
      <Form initialValues={{ new_property: complete }}>
        <PropertyFields namePath={NESTED} />
      </Form>,
    )
    expect(screen.getByLabelText('City')).toHaveValue('Edmonton')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Preview in Google Maps/ })).toBeEnabled(),
    )
  })

  it('reads the values at the root of the form with an empty path', async () => {
    render(
      <Form initialValues={complete}>
        <PropertyFields namePath={WHOLE_FORM} requireSqft={false} />
      </Form>,
    )
    expect(screen.getByLabelText('Address line 1')).toHaveValue('1 Main St')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Preview in Google Maps/ })).toBeEnabled(),
    )
  })
})
```

**Gate:** `pnpm exec vitest run src/shared/property`
**Expect:** all tests in both files pass.

### Step 3. Make Create Cleaning Job use the shared fields

**3a.** Edit `src/features/cleaning-jobs/utils/createJobForm.ts` (three edits, in this order):

Edit 1. Find this exact line:

```ts
import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'
```

Replace it with:

```ts
import type { PropertyValues } from '@/shared/property/propertyForm'

// The property fields moved to src/shared/property so the Clients page can use them too. These names
// stay, so the rest of this feature keeps its imports.
export {
  propertyAddress as newPropertyAddress,
  propertyMapUrl as newPropertyMapUrl,
} from '@/shared/property/propertyForm'
```

Edit 2. Find this exact block:

```ts
/** The property typed in for a client who is not in the system yet. */
export interface NewPropertyValues {
  property_type_id?: string
  sqft?: number
  address_line_1?: string
  address_line_2?: string
  city?: string
  province_state?: string
  postal_code?: string
  country_code?: string
  parking_instructions?: string
}
```

Replace it with:

```ts
/** The property typed in for a client who is not in the system yet. */
export type NewPropertyValues = PropertyValues
```

Edit 3. Find this exact block (the two functions, ending just before the `dependentFieldsToClear` comment) and replace it with nothing (delete it, keep the blank line that follows):

```ts
/** The typed-in address on one line, in the order the database builds it. Blank parts are skipped. */
export function newPropertyAddress(property: NewPropertyValues | undefined): string {
  if (!property) return ''
  return [
    property.address_line_1,
    property.address_line_2,
    property.city,
    property.province_state,
    property.postal_code,
    property.country_code,
  ]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(', ')
}

/**
 * The Google Maps link for the typed-in property, or null until the address is complete: address
 * line 1, city, province / state, postal code and country code must all have a value.
 */
export function newPropertyMapUrl(property: NewPropertyValues | undefined): string | null {
  const complete = [
    property?.address_line_1,
    property?.city,
    property?.province_state,
    property?.postal_code,
    property?.country_code,
  ].every((part) => (part?.trim() ?? '') !== '')
  return complete ? googleMapsSearchUrl(newPropertyAddress(property)) : null
}
```

**3b.** Edit `src/features/cleaning-jobs/components/JobPropertyFields.tsx` (four edits):

Edit 1. Find: `import { NewPropertyFields } from '@/features/cleaning-jobs/components/NewPropertyFields'`
Replace with: `import { PropertyFields } from '@/shared/property/PropertyFields'`

Edit 2. Find: `function propertySearch(text: string): CrudFilters {`
Replace with:

```tsx
// A stable array: the property fields watch this path.
const NEW_PROPERTY_PATH: (string | number)[] = ['new_property']

function propertySearch(text: string): CrudFilters {
```

Edit 3. Find (new-client mode):

```tsx
          </Typography.Title>
        </Col>
        <NewPropertyFields />
```

Replace with:

```tsx
          </Typography.Title>
        </Col>
        <PropertyFields namePath={NEW_PROPERTY_PATH} />
```

Edit 4. Find (new-property mode):

```tsx
          onAction={pickExistingProperty}
        />
        <NewPropertyFields />
```

Replace with:

```tsx
          onAction={pickExistingProperty}
        />
        <PropertyFields namePath={NEW_PROPERTY_PATH} />
```

**3c.** Delete the old component:

```bash
git rm src/features/cleaning-jobs/components/NewPropertyFields.tsx
```

**Gate:** `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs src/shared/property`
**Expect:** all pass with no changes to any existing cleaning-jobs test. A failure in an existing Create Cleaning Job test: stop and report.

## Phase B. The Clients data layer

### Step 4. Add the `ClientProperty` type

Edit `src/types/db.ts`. Find this exact line:

```ts
type CleaningJobListReturn = PublicFunctions['get_cleaning_jobs']['Returns'][number]
```

Replace it with:

```ts
type ClientPropertyReturn = PublicFunctions['get_client_properties']['Returns'][number]
// A property of a client, with its one-line address. The generated type says every column is
// always set; these three are optional in the table, so they can be null.
export type ClientProperty = Omit<
  ClientPropertyReturn,
  'sqft' | 'address_line_2' | 'parking_instructions'
> & {
  sqft: number | null
  address_line_2: string | null
  parking_instructions: string | null
}
type CleaningJobListReturn = PublicFunctions['get_cleaning_jobs']['Returns'][number]
```

**Gate:** `pnpm typecheck`
**Expect:** passes. An error that `get_client_properties` does not exist: T3C-B66 types are missing; stop and report.

### Step 5. Create the utils and their tests

Create `src/features/clients/utils/clientPropertyKeys.ts`:

```ts
/** The first part of every query key that holds client properties. Invalidate this to refresh them all. */
export const CLIENT_PROPERTIES_KEY = 'client-properties'

/** The query key for the properties of these clients. */
export function clientPropertiesKey(clientIds: string[]): string[] {
  return [CLIENT_PROPERTIES_KEY, ...clientIds]
}
```

Create `src/features/clients/utils/clientPropertyKeys.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  CLIENT_PROPERTIES_KEY,
  clientPropertiesKey,
} from '@/features/clients/utils/clientPropertyKeys'

describe('clientPropertiesKey', () => {
  it('starts with the shared key, then the client ids', () => {
    expect(clientPropertiesKey(['c1', 'c2'])).toEqual([CLIENT_PROPERTIES_KEY, 'c1', 'c2'])
  })
})
```

Create `src/features/clients/utils/propertyInput.ts`:

```ts
import type { PropertyValues } from '@/shared/property/propertyForm'
import type { ClientProperty } from '@/types/db'

/** What the create and update functions take. An empty optional value is `undefined`. */
export interface ClientPropertyInput {
  propertyTypeId: string
  addressLine1: string
  city: string
  provinceState: string
  postalCode: string
  countryCode: string
  sqft?: number
  addressLine2?: string
  parkingInstructions?: string
}

/** The form values as the function input. A cleared number or text becomes undefined. */
export function toPropertyInput(values: PropertyValues): ClientPropertyInput {
  return {
    propertyTypeId: values.property_type_id ?? '',
    addressLine1: values.address_line_1 ?? '',
    city: values.city ?? '',
    provinceState: values.province_state ?? '',
    postalCode: values.postal_code ?? '',
    countryCode: values.country_code ?? '',
    sqft: values.sqft ?? undefined,
    addressLine2: values.address_line_2 ?? undefined,
    parkingInstructions: values.parking_instructions ?? undefined,
  }
}

/** A saved property as form values. A null becomes undefined, which is how the form holds "empty". */
export function toFormValues(property: ClientProperty): PropertyValues {
  return {
    property_type_id: property.property_type_id,
    sqft: property.sqft ?? undefined,
    address_line_1: property.address_line_1,
    address_line_2: property.address_line_2 ?? undefined,
    city: property.city,
    province_state: property.province_state,
    postal_code: property.postal_code,
    country_code: property.country_code,
    parking_instructions: property.parking_instructions ?? undefined,
  }
}
```

Create `src/features/clients/utils/propertyInput.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { toFormValues, toPropertyInput } from '@/features/clients/utils/propertyInput'
import type { ClientProperty } from '@/types/db'

const property: ClientProperty = {
  id: 'p1',
  client_id: 'c1',
  property_type_id: 't1',
  sqft: null,
  address_line_1: '1 Main St',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0N3',
  country_code: 'CA',
  parking_instructions: null,
  summary_address: '1 Main St, Edmonton, AB, T5J 0N3, CA',
}

describe('toFormValues', () => {
  it('turns nulls into undefined and keeps the rest', () => {
    expect(toFormValues(property)).toEqual({
      property_type_id: 't1',
      sqft: undefined,
      address_line_1: '1 Main St',
      address_line_2: undefined,
      city: 'Edmonton',
      province_state: 'AB',
      postal_code: 'T5J 0N3',
      country_code: 'CA',
      parking_instructions: undefined,
    })
  })
})

describe('toPropertyInput', () => {
  it('maps the form values to the function input', () => {
    expect(
      toPropertyInput({
        property_type_id: 't1',
        sqft: 1200,
        address_line_1: '1 Main St',
        address_line_2: 'Unit 4',
        city: 'Edmonton',
        province_state: 'AB',
        postal_code: 'T5J 0N3',
        country_code: 'CA',
        parking_instructions: 'Rear lane',
      }),
    ).toEqual({
      propertyTypeId: 't1',
      sqft: 1200,
      addressLine1: '1 Main St',
      addressLine2: 'Unit 4',
      city: 'Edmonton',
      provinceState: 'AB',
      postalCode: 'T5J 0N3',
      countryCode: 'CA',
      parkingInstructions: 'Rear lane',
    })
  })

  it('leaves a cleared number undefined (the form gives null at run time)', () => {
    const input = toPropertyInput({ sqft: null as unknown as undefined })
    expect(input.sqft).toBeUndefined()
    expect(input.addressLine1).toBe('')
  })
})
```

Create `src/features/clients/utils/resolveSelection.ts`:

```ts
import type { ClientProperty } from '@/types/db'

/** The URL param that holds the chosen property id, or `new` while a property is being added. */
export const PROPERTY_PARAM = 'property'
export const NEW_PROPERTY_PARAM = 'new'

export type PropertySelection =
  { mode: 'add' } | { mode: 'edit'; property: ClientProperty } | { mode: 'empty' }

/**
 * What the Properties section shows. `new` is add mode. Otherwise the property with that id, and when
 * the param is missing or matches nothing, the first property. A client with none is `empty`.
 */
export function resolveSelection(
  param: string | null,
  properties: ClientProperty[],
): PropertySelection {
  if (param === NEW_PROPERTY_PARAM) return { mode: 'add' }
  const property = properties.find((candidate) => candidate.id === param) ?? properties[0]
  return property ? { mode: 'edit', property } : { mode: 'empty' }
}
```

Create `src/features/clients/utils/resolveSelection.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { resolveSelection } from '@/features/clients/utils/resolveSelection'
import type { ClientProperty } from '@/types/db'

function property(id: string): ClientProperty {
  return {
    id,
    client_id: 'c1',
    property_type_id: 't1',
    sqft: null,
    address_line_1: id,
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0N3',
    country_code: 'CA',
    parking_instructions: null,
    summary_address: id,
  }
}

const a = property('a')
const b = property('b')

describe('resolveSelection', () => {
  it('selects the first property when there is no param', () => {
    expect(resolveSelection(null, [a, b])).toEqual({ mode: 'edit', property: a })
  })

  it('selects the property named by the param', () => {
    expect(resolveSelection('b', [a, b])).toEqual({ mode: 'edit', property: b })
  })

  it('falls back to the first property when the param matches nothing', () => {
    expect(resolveSelection('gone', [a, b])).toEqual({ mode: 'edit', property: a })
  })

  it('is add mode for `new`, even when the client has properties', () => {
    expect(resolveSelection('new', [a, b])).toEqual({ mode: 'add' })
  })

  it('is empty when the client has no properties', () => {
    expect(resolveSelection(null, [])).toEqual({ mode: 'empty' })
  })
})
```

**Gate:** `pnpm exec vitest run src/features/clients/utils`
**Expect:** all tests pass.

### Step 6. Create the API functions and their tests

Create `src/features/clients/api/getClientProperties.ts`:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { ClientProperty } from '@/types/db'

/**
 * Calls get_client_properties: the properties of these clients, ordered by client and address, each
 * with its one-line address. An empty list of ids gives no properties.
 */
export async function getClientProperties(
  client: AppSupabaseClient,
  clientIds: string[],
): Promise<ClientProperty[]> {
  const { data, error } = await client.rpc('get_client_properties', { p_client_ids: clientIds })
  if (error) throw new Error(error.message)
  return data as ClientProperty[]
}
```

Create `src/features/clients/api/getClientProperties.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { getClientProperties } from '@/features/clients/api/getClientProperties'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getClientProperties', () => {
  it('calls get_client_properties with the client ids and returns the rows', async () => {
    const rows = [{ id: 'p1' }]
    const rpc = vi.fn().mockResolvedValue({ data: rows, error: null })
    const result = await getClientProperties({ rpc } as unknown as AppSupabaseClient, ['c1', 'c2'])
    expect(rpc).toHaveBeenCalledWith('get_client_properties', { p_client_ids: ['c1', 'c2'] })
    expect(result).toBe(rows)
  })

  it('throws the database message', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'No access' } })
    await expect(
      getClientProperties({ rpc } as unknown as AppSupabaseClient, ['c1']),
    ).rejects.toThrow('No access')
  })
})
```

Create `src/features/clients/api/createClientProperty.ts`:

```ts
import type { ClientPropertyInput } from '@/features/clients/utils/propertyInput'
import type { AppSupabaseClient } from '@/shared/supabase'

/** Calls create_client_property: adds a property to a client. Returns the new property id. */
export async function createClientProperty(
  client: AppSupabaseClient,
  clientId: string,
  input: ClientPropertyInput,
): Promise<string> {
  const { data, error } = await client.rpc('create_client_property', {
    p_client_id: clientId,
    p_property_type_id: input.propertyTypeId,
    p_address_line_1: input.addressLine1,
    p_city: input.city,
    p_province_state: input.provinceState,
    p_postal_code: input.postalCode,
    p_country_code: input.countryCode,
    p_sqft: input.sqft,
    p_address_line_2: input.addressLine2,
    p_parking_instructions: input.parkingInstructions,
  })
  if (error) throw new Error(error.message)
  return data
}
```

Create `src/features/clients/api/createClientProperty.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { createClientProperty } from '@/features/clients/api/createClientProperty'
import type { AppSupabaseClient } from '@/shared/supabase'

const input = {
  propertyTypeId: 't1',
  addressLine1: '1 Main St',
  city: 'Edmonton',
  provinceState: 'AB',
  postalCode: 'T5J 0N3',
  countryCode: 'CA',
}

describe('createClientProperty', () => {
  it('calls create_client_property and returns the new id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'p9', error: null })
    const id = await createClientProperty({ rpc } as unknown as AppSupabaseClient, 'c1', {
      ...input,
      sqft: 900,
    })
    expect(rpc).toHaveBeenCalledWith('create_client_property', {
      p_client_id: 'c1',
      p_property_type_id: 't1',
      p_address_line_1: '1 Main St',
      p_city: 'Edmonton',
      p_province_state: 'AB',
      p_postal_code: 'T5J 0N3',
      p_country_code: 'CA',
      p_sqft: 900,
      p_address_line_2: undefined,
      p_parking_instructions: undefined,
    })
    expect(id).toBe('p9')
  })

  it('throws the database message', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'That client no longer exists' },
    })
    await expect(
      createClientProperty({ rpc } as unknown as AppSupabaseClient, 'c1', input),
    ).rejects.toThrow('That client no longer exists')
  })
})
```

Create `src/features/clients/api/updateClientProperty.ts`:

```ts
import type { ClientPropertyInput } from '@/features/clients/utils/propertyInput'
import type { AppSupabaseClient } from '@/shared/supabase'

/** Calls update_client_property: replaces every editable field of a property. Returns its id. */
export async function updateClientProperty(
  client: AppSupabaseClient,
  propertyId: string,
  input: ClientPropertyInput,
): Promise<string> {
  const { data, error } = await client.rpc('update_client_property', {
    p_property_id: propertyId,
    p_property_type_id: input.propertyTypeId,
    p_address_line_1: input.addressLine1,
    p_city: input.city,
    p_province_state: input.provinceState,
    p_postal_code: input.postalCode,
    p_country_code: input.countryCode,
    p_sqft: input.sqft,
    p_address_line_2: input.addressLine2,
    p_parking_instructions: input.parkingInstructions,
  })
  if (error) throw new Error(error.message)
  return data
}
```

Create `src/features/clients/api/updateClientProperty.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { updateClientProperty } from '@/features/clients/api/updateClientProperty'
import type { AppSupabaseClient } from '@/shared/supabase'

const input = {
  propertyTypeId: 't1',
  addressLine1: '1 Main St',
  addressLine2: 'Unit 4',
  city: 'Newtown',
  provinceState: 'AB',
  postalCode: 'T5J 0N3',
  countryCode: 'CA',
  parkingInstructions: 'Rear lane',
}

describe('updateClientProperty', () => {
  it('calls update_client_property with every field', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'p1', error: null })
    const id = await updateClientProperty({ rpc } as unknown as AppSupabaseClient, 'p1', input)
    expect(rpc).toHaveBeenCalledWith('update_client_property', {
      p_property_id: 'p1',
      p_property_type_id: 't1',
      p_address_line_1: '1 Main St',
      p_city: 'Newtown',
      p_province_state: 'AB',
      p_postal_code: 'T5J 0N3',
      p_country_code: 'CA',
      p_sqft: undefined,
      p_address_line_2: 'Unit 4',
      p_parking_instructions: 'Rear lane',
    })
    expect(id).toBe('p1')
  })

  it('throws the database message', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'That property no longer exists' },
    })
    await expect(
      updateClientProperty({ rpc } as unknown as AppSupabaseClient, 'p1', input),
    ).rejects.toThrow('That property no longer exists')
  })
})
```

Create `src/features/clients/api/deleteClientProperty.ts`:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Calls delete_client_property: deletes a property. A property that a cleaning job uses is refused,
 * with the database's message.
 */
export async function deleteClientProperty(
  client: AppSupabaseClient,
  propertyId: string,
): Promise<void> {
  const { error } = await client.rpc('delete_client_property', { p_property_id: propertyId })
  if (error) throw new Error(error.message)
}
```

Create `src/features/clients/api/deleteClientProperty.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { deleteClientProperty } from '@/features/clients/api/deleteClientProperty'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('deleteClientProperty', () => {
  it('calls delete_client_property with the property id', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null })
    await deleteClientProperty({ rpc } as unknown as AppSupabaseClient, 'p1')
    expect(rpc).toHaveBeenCalledWith('delete_client_property', { p_property_id: 'p1' })
  })

  it('throws the database message when the property has cleaning jobs', async () => {
    const rpc = vi.fn().mockResolvedValue({
      error: { message: 'This property has cleaning jobs, so it cannot be deleted' },
    })
    await expect(
      deleteClientProperty({ rpc } as unknown as AppSupabaseClient, 'p1'),
    ).rejects.toThrow('This property has cleaning jobs, so it cannot be deleted')
  })
})
```

**Gate:** `pnpm exec vitest run src/features/clients/api`
**Expect:** all tests pass. A type error that an `rpc` argument or name is unknown: the generated types differ from T3C-B66; stop and report.

### Step 7. Create the hook and its test

Create `src/features/clients/hooks/useClientProperties.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { getClientProperties } from '@/features/clients/api/getClientProperties'
import { clientPropertiesKey } from '@/features/clients/utils/clientPropertyKeys'
import { supabase } from '@/shared/supabase'
import type { ClientProperty } from '@/types/db'

const NO_PROPERTIES: ClientProperty[] = []

/**
 * The properties of these clients (get_client_properties), in one call. `isLoaded` is false until
 * they have loaded. Nothing loads without a client id.
 */
export function useClientProperties(clientIds: string[]): {
  properties: ClientProperty[]
  isLoaded: boolean
  error: Error | null
} {
  const query = useQuery({
    queryKey: clientPropertiesKey(clientIds),
    queryFn: () => getClientProperties(supabase, clientIds),
    enabled: clientIds.length > 0,
  })
  return {
    properties: query.data ?? NO_PROPERTIES,
    isLoaded: query.isSuccess,
    error: query.error,
  }
}
```

Create `src/features/clients/hooks/useClientProperties.test.tsx`:

```tsx
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'

const useQuery = vi.fn()
const getClientProperties = vi.fn()

vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: unknown) => useQuery(options) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/clients/api/getClientProperties', () => ({
  getClientProperties: (...args: unknown[]) => getClientProperties(...args) as unknown,
}))

interface QueryOptions {
  queryKey: unknown
  enabled: boolean
  queryFn: () => unknown
}

describe('useClientProperties', () => {
  it('loads the properties of the given clients', () => {
    const rows = [{ id: 'p1' }]
    useQuery.mockReturnValue({ data: rows, isSuccess: true, error: null })
    const { result } = renderHook(() => useClientProperties(['c1']))
    expect(result.current).toEqual({ properties: rows, isLoaded: true, error: null })
    const options = useQuery.mock.lastCall?.[0] as QueryOptions
    expect(options.queryKey).toEqual(['client-properties', 'c1'])
    expect(options.enabled).toBe(true)
    void options.queryFn()
    expect(getClientProperties).toHaveBeenCalledWith({ tag: 'client' }, ['c1'])
  })

  it('does not load without a client id', () => {
    useQuery.mockReturnValue({ data: undefined, isSuccess: false, error: null })
    const { result } = renderHook(() => useClientProperties([]))
    expect(result.current).toEqual({ properties: [], isLoaded: false, error: null })
    expect((useQuery.mock.lastCall?.[0] as QueryOptions).enabled).toBe(false)
  })
})
```

**Gate:** `pnpm exec vitest run src/features/clients/hooks/useClientProperties.test.tsx && pnpm lint && pnpm typecheck`
**Expect:** all pass.

## Phase C. The screens

### Step 8. The Properties column on the Clients list

Create `src/features/clients/components/ClientPropertyAddresses.tsx`:

```tsx
import { Flex, Typography } from 'antd'
import { AddressLink } from '@/shared/maps/AddressLink'
import type { ClientProperty } from '@/types/db'

interface Props {
  /** The properties of one client. */
  properties: ClientProperty[]
  /** False while they are loading, so "No properties" is not shown for a moment first. */
  isLoaded: boolean
}

/** The one-line addresses of a client's properties, one per line, each linking to Google Maps. */
export function ClientPropertyAddresses({ properties, isLoaded }: Props) {
  if (!isLoaded) return null
  if (properties.length === 0)
    return <Typography.Text type="secondary">No properties</Typography.Text>
  return (
    <Flex vertical gap={2}>
      {properties.map((property) => (
        <AddressLink key={property.id} address={property.summary_address} />
      ))}
    </Flex>
  )
}
```

Create `src/features/clients/components/ClientPropertyAddresses.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'
import type { ClientProperty } from '@/types/db'

function property(id: string, address: string): ClientProperty {
  return {
    id,
    client_id: 'c1',
    property_type_id: 't1',
    sqft: null,
    address_line_1: address,
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0N3',
    country_code: 'CA',
    parking_instructions: null,
    summary_address: address,
  }
}

describe('ClientPropertyAddresses', () => {
  it('shows nothing while loading', () => {
    const { container } = render(<ClientPropertyAddresses properties={[]} isLoaded={false} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('says there are no properties', () => {
    render(<ClientPropertyAddresses properties={[]} isLoaded />)
    expect(screen.getByText('No properties')).toBeInTheDocument()
  })

  it('shows each address as a Google Maps link', () => {
    render(
      <ClientPropertyAddresses
        properties={[property('p1', '1 Main St, Edmonton'), property('p2', '2 Side St, Leduc')]}
        isLoaded
      />,
    )
    expect(screen.getByRole('link', { name: /1 Main St, Edmonton/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /2 Side St, Leduc/ })).toBeInTheDocument()
  })
})
```

Edit `src/features/clients/pages/ClientList.tsx` (three edits):

Edit 1. Find: `import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'`
Replace with:

```tsx
import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
```

Edit 2. Find: `  // The preset text is applied once, when the page opens.`
Replace with:

```tsx
// The properties of the clients on this page, in one call.
const clientIds = (tableProps.dataSource ?? []).map((row) => row.id)
const { properties, isLoaded: propertiesLoaded } = useClientProperties(clientIds)

// The preset text is applied once, when the page opens.
```

Edit 3. Find:

```tsx
          render={(_, record) => <CompanyTag company={record.companies} />}
        />
```

Replace with:

```tsx
          render={(_, record) => <CompanyTag company={record.companies} />}
        />
        <Table.Column<ClientListRow>
          title="Properties"
          render={(_, record) => (
            <ClientPropertyAddresses
              properties={properties.filter((property) => property.client_id === record.id)}
              isLoaded={propertiesLoaded}
            />
          )}
        />
```

Edit `src/features/clients/pages/ClientList.test.tsx` (four edits):

Edit 1. Find: `import type { ClientListRow } from '@/types/db'`
Replace with: `import type { ClientListRow, ClientProperty } from '@/types/db'`

Edit 2. Find: `const useTable = vi.fn()`
Replace with:

```tsx
const useTable = vi.fn()
const useClientProperties = vi.fn(
  (_ids: string[]): { properties: ClientProperty[]; isLoaded: boolean } => ({
    properties: [],
    isLoaded: false,
  }),
)
```

Edit 3. Find: `vi.mock('@/features/clients/components/DeleteClientButton', () => ({`
Replace with:

```tsx
vi.mock('@/features/clients/hooks/useClientProperties', () => ({
  useClientProperties: (ids: string[]) => useClientProperties(ids),
}))

vi.mock('@/features/clients/components/DeleteClientButton', () => ({
```

Edit 4. Find: `describe('ClientList after a reload', () => {`
Replace with:

```tsx
const mainStreet: ClientProperty = {
  id: 'p1',
  client_id: 'c1',
  property_type_id: 't1',
  sqft: null,
  address_line_1: '1 Main St',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0N3',
  country_code: 'CA',
  parking_instructions: null,
  summary_address: '1 Main St, Edmonton, AB, T5J 0N3, CA',
}

describe('ClientList properties', () => {
  it('asks for the properties of the clients on the page in one call', () => {
    useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
    render(
      <MemoryRouter>
        <ClientList />
      </MemoryRouter>,
    )
    expect(useClientProperties).toHaveBeenLastCalledWith(['c1', 'c2'])
  })

  it('shows each client its own addresses, and "No properties" when it has none', () => {
    useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
    useClientProperties.mockReturnValue({ properties: [mainStreet], isLoaded: true })
    render(
      <MemoryRouter>
        <ClientList />
      </MemoryRouter>,
    )
    expect(screen.getByRole('columnheader', { name: 'Properties' })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(first).getByText('1 Main St, Edmonton, AB, T5J 0N3, CA')).toBeInTheDocument()
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(second).getByText('No properties')).toBeInTheDocument()
  })
})

describe('ClientList after a reload', () => {
```

**Gate:** `pnpm exec vitest run src/features/clients/components/ClientPropertyAddresses.test.tsx src/features/clients/pages/ClientList.test.tsx`
**Expect:** all pass, including every test that existed before. An existing test failing: stop and report.

### Step 9. The Properties section of the Edit Client page

Create `src/features/clients/components/ClientPropertiesSection.tsx`:

```tsx
import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Divider,
  Flex,
  Form,
  Modal,
  Popconfirm,
  Row,
  Select,
  Spin,
  Typography,
  message,
} from 'antd'
import { useSearchParams } from 'react-router'
import { createClientProperty } from '@/features/clients/api/createClientProperty'
import { deleteClientProperty } from '@/features/clients/api/deleteClientProperty'
import { updateClientProperty } from '@/features/clients/api/updateClientProperty'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
import { CLIENT_PROPERTIES_KEY } from '@/features/clients/utils/clientPropertyKeys'
import { toFormValues, toPropertyInput } from '@/features/clients/utils/propertyInput'
import {
  NEW_PROPERTY_PARAM,
  PROPERTY_PARAM,
  resolveSelection,
} from '@/features/clients/utils/resolveSelection'
import { PropertyFields } from '@/shared/property/PropertyFields'
import { hasPropertyChanges, type PropertyValues } from '@/shared/property/propertyForm'
import { supabase } from '@/shared/supabase'

// The whole form is the property, so its values sit at the root. A stable array: the fields watch it.
const WHOLE_FORM: (string | number)[] = []
const NO_VALUES: PropertyValues = {}

interface Props {
  clientId: string
}

/**
 * The properties of one client on the Edit Client page: a dropdown, the property fields for the chosen
 * property, and Add, Update and Delete. The chosen property is kept in the URL (`?property=<id>`, or
 * `?property=new` while adding). With no param the first property is chosen.
 */
export function ClientPropertiesSection({ clientId }: Props) {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [form] = Form.useForm<PropertyValues>()
  const [busy, setBusy] = useState(false)
  const clientIds = useMemo(() => [clientId], [clientId])
  const { properties, isLoaded, error } = useClientProperties(clientIds)

  const selection = resolveSelection(searchParams.get(PROPERTY_PARAM), properties)
  const savedProperty = selection.mode === 'edit' ? selection.property : undefined
  const selectionKey = savedProperty ? savedProperty.id : selection.mode
  const initial = useMemo(
    () => (savedProperty ? toFormValues(savedProperty) : NO_VALUES),
    [savedProperty],
  )

  // Only a change of the chosen property resets the form. A refetch of the same property must not
  // wipe what the user has typed.
  useEffect(() => {
    if (!isLoaded || selection.mode === 'empty') return
    form.resetFields()
    form.setFieldsValue(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, selectionKey, form])

  const values = Form.useWatch(WHOLE_FORM, form) as PropertyValues | undefined
  const dirty = selection.mode !== 'empty' && hasPropertyChanges(initial, values)

  function setParam(value: string | null) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      if (value === null) next.delete(PROPERTY_PARAM)
      else next.set(PROPERTY_PARAM, value)
      return next
    })
  }

  // Never drop typed changes silently.
  function confirmDiscard(proceed: () => void) {
    if (!dirty) {
      proceed()
      return
    }
    Modal.confirm({
      title: 'Discard your changes?',
      content: 'What you typed for this property has not been updated yet.',
      okText: 'Discard',
      cancelText: 'Keep editing',
      onOk: proceed,
    })
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: [CLIENT_PROPERTIES_KEY] })
  }

  async function onFinish(formValues: PropertyValues) {
    setBusy(true)
    try {
      const input = toPropertyInput(formValues)
      if (selection.mode === 'add') {
        const newId = await createClientProperty(supabase, clientId, input)
        await refresh()
        void message.success('Property added')
        setParam(newId)
      } else if (selection.mode === 'edit') {
        await updateClientProperty(supabase, selection.property.id, input)
        await refresh()
        void message.success('Property updated')
      }
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'The change failed')
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (selection.mode !== 'edit') return
    setBusy(true)
    try {
      await deleteClientProperty(supabase, selection.property.id)
      await refresh()
      void message.success('Property deleted')
      setParam(null)
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <Divider />
      <Typography.Title level={4}>Properties</Typography.Title>
      {error ? (
        <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
      ) : null}
      <Form
        form={form}
        layout="vertical"
        onFinish={(formValues: PropertyValues) => void onFinish(formValues)}
      >
        {!isLoaded && !error ? <Spin /> : null}
        {isLoaded ? (
          <>
            <Flex gap={8} align="end" wrap style={{ marginBottom: 16 }}>
              <Flex vertical gap={4} style={{ flex: 1, minWidth: 240 }}>
                <label htmlFor="client-property-select">Property</label>
                <Select
                  id="client-property-select"
                  value={savedProperty?.id}
                  placeholder={
                    selection.mode === 'add' ? 'Adding a new property' : 'Choose a property'
                  }
                  disabled={properties.length === 0}
                  options={properties.map((property) => ({
                    value: property.id,
                    label: property.summary_address,
                  }))}
                  onChange={(id: string) => confirmDiscard(() => setParam(id))}
                />
              </Flex>
              <Button
                icon={<PlusOutlined />}
                disabled={selection.mode === 'add'}
                onClick={() => confirmDiscard(() => setParam(NEW_PROPERTY_PARAM))}
              >
                Add property
              </Button>
              {selection.mode === 'edit' ? (
                <Popconfirm
                  title={`Delete ${selection.property.summary_address}?`}
                  description="This cannot be undone."
                  okText="Delete"
                  okButtonProps={{ danger: true }}
                  cancelText="Cancel"
                  onConfirm={() => void onDelete()}
                >
                  <Button danger icon={<DeleteOutlined />} loading={busy}>
                    Delete property
                  </Button>
                </Popconfirm>
              ) : null}
            </Flex>
            {selection.mode === 'empty' ? (
              <Typography.Paragraph type="secondary">
                This client has no properties yet.
              </Typography.Paragraph>
            ) : (
              <>
                <Row gutter={16}>
                  <PropertyFields namePath={WHOLE_FORM} requireSqft={false} />
                </Row>
                <Flex gap={8}>
                  {selection.mode === 'add' ? (
                    <>
                      <Button type="primary" htmlType="submit" loading={busy}>
                        Create property
                      </Button>
                      <Button onClick={() => confirmDiscard(() => setParam(null))}>Cancel</Button>
                    </>
                  ) : (
                    <Button type="primary" htmlType="submit" loading={busy} disabled={!dirty}>
                      Update
                    </Button>
                  )}
                </Flex>
              </>
            )}
          </>
        ) : null}
      </Form>
    </section>
  )
}
```

Create `src/features/clients/components/ClientPropertiesSection.test.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ClientPropertiesSection } from '@/features/clients/components/ClientPropertiesSection'
import type { ClientProperty } from '@/types/db'

const useClientProperties = vi.fn()
const createClientProperty = vi.fn()
const updateClientProperty = vi.fn()
const deleteClientProperty = vi.fn()
const invalidateQueries = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({
    invalidateQueries: (args: unknown) => invalidateQueries(args) as unknown,
  }),
}))
vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({ selectProps: { options: [{ value: 't1', label: 'House' }] } }),
}))
vi.mock('@/features/clients/hooks/useClientProperties', () => ({
  useClientProperties: (ids: unknown) => useClientProperties(ids) as unknown,
}))
vi.mock('@/features/clients/api/createClientProperty', () => ({
  createClientProperty: (...args: unknown[]) => createClientProperty(...args) as unknown,
}))
vi.mock('@/features/clients/api/updateClientProperty', () => ({
  updateClientProperty: (...args: unknown[]) => updateClientProperty(...args) as unknown,
}))
vi.mock('@/features/clients/api/deleteClientProperty', () => ({
  deleteClientProperty: (...args: unknown[]) => deleteClientProperty(...args) as unknown,
}))

function property(id: string, address: string): ClientProperty {
  return {
    id,
    client_id: 'c1',
    property_type_id: 't1',
    sqft: 1200,
    address_line_1: address,
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0N3',
    country_code: 'CA',
    parking_instructions: null,
    summary_address: `${address}, Edmonton, AB, T5J 0N3, CA`,
  }
}

const first = property('p-a', '1 A St')
const second = property('p-b', '2 B St')

function renderSection(url = '/clients/edit/c1') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ClientPropertiesSection clientId="c1" />
    </MemoryRouter>,
  )
}

function loaded(properties: ClientProperty[]) {
  useClientProperties.mockReturnValue({ properties, isLoaded: true, error: null })
}

describe('ClientPropertiesSection', () => {
  it('asks for the properties of this client', () => {
    loaded([first])
    renderSection()
    expect(useClientProperties).toHaveBeenCalledWith(['c1'])
  })

  it('selects the first property by default, with Update off', async () => {
    loaded([first, second])
    renderSection()
    await waitFor(() => expect(screen.getByLabelText('Address line 1')).toHaveValue('1 A St'))
    expect(screen.getByRole('button', { name: 'Update' })).toBeDisabled()
  })

  it('selects the property named in the URL', async () => {
    loaded([first, second])
    renderSection('/clients/edit/c1?property=p-b')
    await waitFor(() => expect(screen.getByLabelText('Address line 1')).toHaveValue('2 B St'))
  })

  it('turns Update on after a change, and sends the property id and the form values', async () => {
    updateClientProperty.mockResolvedValue('p-a')
    loaded([first, second])
    const user = userEvent.setup()
    renderSection()
    await waitFor(() => expect(screen.getByLabelText('City')).toHaveValue('Edmonton'))
    const city = screen.getByLabelText('City')
    await user.clear(city)
    await user.type(city, 'Newtown')
    const update = screen.getByRole('button', { name: 'Update' })
    await waitFor(() => expect(update).toBeEnabled())
    await user.click(update)
    await waitFor(() =>
      expect(updateClientProperty).toHaveBeenCalledWith(
        { tag: 'client' },
        'p-a',
        expect.objectContaining({
          city: 'Newtown',
          addressLine1: '1 A St',
          propertyTypeId: 't1',
          countryCode: 'CA',
          sqft: 1200,
        }),
      ),
    )
    await waitFor(() =>
      expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['client-properties'] }),
    )
  })

  it('is in add mode for ?property=new, with Create property and Cancel instead of Update', async () => {
    loaded([first])
    renderSection('/clients/edit/c1?property=new')
    expect(await screen.findByRole('button', { name: 'Create property' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Address line 1')).toHaveValue('')
  })

  it('deletes the chosen property after a confirmation', async () => {
    deleteClientProperty.mockResolvedValue(undefined)
    loaded([first, second])
    const user = userEvent.setup()
    renderSection()
    await user.click(await screen.findByRole('button', { name: 'Delete property' }))
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(deleteClientProperty).toHaveBeenCalledWith({ tag: 'client' }, 'p-a'))
  })

  it('says so when the client has no properties, and still offers Add property', async () => {
    loaded([])
    renderSection()
    expect(await screen.findByText('This client has no properties yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add property' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Delete property' })).not.toBeInTheDocument()
  })

  it('shows the error when the properties cannot be loaded', () => {
    useClientProperties.mockReturnValue({
      properties: [],
      isLoaded: false,
      error: new Error('No access'),
    })
    renderSection()
    expect(screen.getByText('No access')).toBeInTheDocument()
  })
})
```

**Gate:** `pnpm exec vitest run src/features/clients/components/ClientPropertiesSection.test.tsx`
**Expect:** all pass. If a test fails because of how antd renders in jsdom (a label, the Popconfirm button name), stop and report which assertion; do not weaken the assertion.

### Step 10. Put the section on the Edit Client page

Edit `src/features/clients/pages/ClientEdit.tsx` (two edits):

Edit 1. Find: `import { PreferredCleanerSelect } from '@/features/clients/components/PreferredCleanerSelect'`
Replace with:

```tsx
import { ClientPropertiesSection } from '@/features/clients/components/ClientPropertiesSection'
import { PreferredCleanerSelect } from '@/features/clients/components/PreferredCleanerSelect'
```

Edit 2. Find:

```tsx
      </Form>
    </Edit>
```

Replace with:

```tsx
      </Form>
      {id ? <ClientPropertiesSection clientId={id} /> : null}
    </Edit>
```

**Gate:** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`
**Expect:** all pass. The empty `VITE_*` variables prove no test needs `.env.local` (Fact 8). A failure that mentions `VITE_SUPABASE_URL`: a test reaches `@/shared/supabase` without a mock; stop and report which file.

## Phase D. Docs and the full gate

### Step 11. Update `AGENTS.md`

Edit `AGENTS.md`. Find this exact line (in the Layout block):

```
    maps/                      AddressLink and googleMapsUrl (Google Maps links)
```

Replace it with:

```
    maps/                      AddressLink and googleMapsUrl (Google Maps links)
    property/                  PropertyFields (the property form fields) and propertyForm helpers, shared by Cleaning Jobs and Clients
```

**Gate:** `grep -n "property/ " AGENTS.md`
**Expect:** one line, in the Layout block.

### Step 12. Format, full gate and a check in the browser

```bash
pnpm exec prettier --write src/shared/property src/features/clients src/features/cleaning-jobs/utils/createJobForm.ts src/features/cleaning-jobs/components/JobPropertyFields.tsx src/types/db.ts AGENTS.md .claude/plans/T3C-B66-Client-Properties-Backend.md .claude/plans/T3C-B67-Client-Properties-Frontend.md && git diff --stat
```

**Gate:** the command above. **Expect:** Prettier lists the files it checked; `git diff --stat` shows only files named in this plan (plus the deleted `NewPropertyFields.tsx`). Prettier changing a file this plan did not touch: stop and report.

```bash
pnpm test:all
```

**Gate:** `pnpm test:all` (needs Docker: `pnpm db:start`)
**Expect:** lint, typecheck, Vitest, pgTAP, Deno and Playwright all pass. The e2e `clients.spec.ts` must still pass unchanged (Fact 9). A failure: stop and report the first failing test.

Manual check (`pnpm dev`, sign in as an Admin, `pnpm db:reset` data):

1. Clients list: a **Properties** column shows one address link per property, and "No properties" for a client with none. Reload keeps the page and search (unchanged).
2. Edit a client with two or more properties (the seeds have some, for example the client `e1000000-0000-0000-0000-000000000004`): the first address is selected and Update is off. Change the city: Update turns on. Click it: a "Property updated" message shows, Update turns off, and the Clients list shows the new city.
3. Pick the other property: the URL gets `?property=<id>`; reload keeps it. Type a change, then pick another property: a "Discard your changes?" confirmation shows.
4. **Add property**: empty fields, URL `?property=new`. Submit empty: the required-field messages show. Fill it and click **Create property**: it is added and selected.
5. **Delete property** on a property with cleaning jobs: the message "This property has cleaning jobs, so it cannot be deleted" shows and the property stays. Delete the one you added: it goes, and the first property is selected.
6. Create Cleaning Job: pick "New property" under an existing client and a new client: the property fields look and work as before, and the map preview button enables once the address is complete.

## Rollback

Nothing is applied to UAT or production by this plan. Locally: `git switch main && git branch -D feat/T3C-B67-Client-Properties-Frontend`. After a merge, revert the merge commit; the database functions from T3C-B66 are unused and harmless.

## Implementation record (2026-12-08)

- **Branch.** Implemented on `feat/T3C-B66-B67-Client-Properties`, not on the `feat/T3C-B67-Client-Properties-Frontend` that Step 0 names. The owner asked for one branch for B66 and B67. The B66 commits are on it. The B67 changes are uncommitted.
- **Step 0.** Passed on the B66 branch (`pnpm test`: 123 files, 603 tests). Working tree had only the Fact 13 files plus the B67 work.
- **Steps 1 to 2 (shared property fields).** Done. `propertyForm.test.ts` 7 tests; `PropertyFields.test.tsx` 3 tests. Deviation: the test used `waitFor` callbacks that returned `expect(...)`, which lint rejects (`no-confusing-void-expression`). Changed to braced callbacks. Assertions unchanged.
- **Step 3 (Create Cleaning Job uses the shared fields).** Done. `NewPropertyFields.tsx` removed with `git rm`. `pnpm lint` 0 errors, `pnpm typecheck` passes, 287 cleaning-jobs tests pass. The one lint warning (`CleaningJobFilterBar.tsx`, unused eslint-disable) was already there and that file is unchanged.
- **Step 4 (ClientProperty type).** Done. Typecheck passes.
- **Step 5 (utils).** Done. 9 tests pass.
- **Step 6 (API functions).** Done. 13 tests pass. Deviation: removed a `data as ClientProperty[]` cast that lint flagged as unnecessary.
- **Step 7 (hook).** Done. 2 tests pass.
- **Step 8 (Properties column on Clients list).** Done. 10 tests pass. Deviation: the reload test broke when the new `ClientList properties` tests set `useTable` without `searchFormProps`. Added `searchFormProps: {}` to the two new tests. Also typed the `useClientProperties` mock with vitest's function generic to satisfy lint. No assertion weakened.
- **Step 9 (Properties section on Edit Client).** Done. 8 tests pass. Deviation: `PlusOutlined` and `DeleteOutlined` are marked `aria-hidden` in the component. antd gives each icon a "plus"/"delete" accessible label, so the buttons' names became "plus Add property" and the exact-name queries failed. The icons are decorative, so hiding them is correct and the test assertions are unchanged. Also wrapped the `waitFor` callbacks as in Step 2.
- **Step 10 (Edit Client page).** Done. Full unit suite with `VITE_SUPABASE_URL=` and `VITE_SUPABASE_ANON_KEY=` empty: 135 files, 645 tests pass (no `.env.local` needed).
- **Step 11 (AGENTS.md).** Done. The `property/` line is added to the Layout block.
- **Step 12 (format and full gate).** Prettier ran on the listed paths. `pnpm test:all` exited 0 (Playwright: 18 passed, 8 skipped). That run was before the layout changes below, so it must be run again.
- **Layout changes after Step 12 (owner requests, no plan change in the code paths).**
  - Edit Client top row: Name, Company, Preferred cleaners in one 4-column row (`lg` spans 6, 6, 12).
  - Properties section fields: four across from `lg` (`fourAcross` prop on `PropertyFields`, span 6). Cleaning Jobs keeps two across from `md`.
  - Create Client (`src/features/clients/pages/ClientCreate.tsx`): the same four-column top row as Edit Client (Name, Company, Preferred cleaners; spans 6, 6, 12). No Properties section on the page itself, since a client has no properties until it is saved. Instead, an optional "Add a property now" checkbox shows the property fields (four across); saving creates the client first, then the property. If the property fails, the client is kept and the page opens its Edit screen with the error. Verified in the browser: a client created this way shows its property on the Clients list.
- **Not done.** Commits per the Conventional commits list, a re-run of `pnpm test:all`, a browser check of the layouts, and the PR.

## Conventional commits

Branch: `feat/T3C-B66-B67-Client-Properties` (one branch for B66 and B67; see the record above). Stage explicit paths. Each footer is `Refs: T3C-B67`, then the `Co-Authored-By` line. Every commit leaves the suites green.

1. `refactor(web): move the property form fields to shared` — `src/shared/property/propertyForm.ts`, `src/shared/property/PropertyFields.tsx`, `src/features/cleaning-jobs/utils/createJobForm.ts`, `src/features/cleaning-jobs/components/JobPropertyFields.tsx`, `src/features/cleaning-jobs/components/NewPropertyFields.tsx` (deleted)
2. `test(web): test the shared property fields` — `src/shared/property/propertyForm.test.ts`, `src/shared/property/PropertyFields.test.tsx`
3. `feat(web): add the client property data layer` — `src/types/db.ts`, `src/features/clients/utils/clientPropertyKeys.ts`, `src/features/clients/utils/propertyInput.ts`, `src/features/clients/utils/resolveSelection.ts`, `src/features/clients/api/getClientProperties.ts`, `createClientProperty.ts`, `updateClientProperty.ts`, `deleteClientProperty.ts`, `src/features/clients/hooks/useClientProperties.ts`
4. `test(web): test the client property data layer` — the matching `*.test.ts` and `*.test.tsx` files from Steps 5 to 7
5. `feat(web): show client properties on the Clients list` — `src/features/clients/components/ClientPropertyAddresses.tsx`, `src/features/clients/pages/ClientList.tsx`
6. `test(web): test the Properties column` — `src/features/clients/components/ClientPropertyAddresses.test.tsx`, `src/features/clients/pages/ClientList.test.tsx`
7. `feat(web): add, edit and delete properties on Edit Client` — `src/features/clients/components/ClientPropertiesSection.tsx`, `src/features/clients/pages/ClientEdit.tsx`
8. `test(web): test the client Properties section` — `src/features/clients/components/ClientPropertiesSection.test.tsx`
9. `docs(agents): record the shared property folder` — `AGENTS.md`
10. `docs(plans): add the client properties plans` — `.claude/plans/T3C-B66-Client-Properties-Backend.md`, `.claude/plans/T3C-B67-Client-Properties-Frontend.md`

PR title: `feat(web): manage client properties on Edit Client (T3C-B67)`
PR description and screenshots: export to `.claude/pr/T3C-B67-Client-Properties-Frontend/` (not committed unless asked).
