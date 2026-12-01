# T3C-F45 Create Cleaning Job screen for existing clients

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Stage explicit paths only.

> **Run order for the Create Cleaning Job tickets: F45 → F46 → F47 → F48.** This plan is **first** and needs nothing before it. F46, F47 and F48 each need the one before them to be done (committed on the same branch or merged). Do not start F46 until every Gate in this plan passes.

## Why

Source: ticket T3C-F45, Cleaning Jobs, "Create Screen (Existing Clients)", High.

> As operations, I want to create a cleaning job for existing clients, so it can be tracked accordingly.

1. A **Create** button on the Cleaning Jobs screen opens a Create Cleaning Job screen.
2. The screen has: Date and time, Company, Cleaning type, Client, Contact, Property, Estimated hours, Rate (CAD), Notes.
3. Contact and Property start disabled. Picking a client enables them and limits them to that client's records.

Out of scope for this ticket: saving to the database (T3C-F48), cleaner selection (T3C-F47), new clients (T3C-F46).

## Facts (verified 2026-12-01)

1. Branch `main`. Feature folder `src/features/cleaning-jobs/` has `routes.tsx`, `api.ts`, `hooks.ts`, `timeZone.ts`, `usePreferredTimeZone.ts`, `components/` and `pages/CleaningJobList.tsx`. There is no create page yet.
2. `src/features/cleaning-jobs/routes.tsx` (whole file) registers resource `cleaning_jobs` with only `list: '/cleaning-jobs'` and one `<Route index>`.
3. `src/features/cleaning-jobs/pages/CleaningJobList.tsx` line 111 is exactly `    <List canCreate={false}>`. That is why there is no Create button.
4. Data model (`supabase/migrations/`):
   - `clients (id, company_id, name)`: a client belongs to **one company** (`0007_clients.sql`).
   - `contacts (id, client_id, first_name, last_name, contact_no)` (`0008`).
   - `properties (id, client_id, property_type_id, sqft, address_line_1, address_line_2, city, province_state, postal_code, country_code, parking_instructions)` (`0019`).
   - `cleaning_types (id, name)`; a job can have **several** cleaning types through `cleaning_job_cleaning_types` (`0026`). The create form therefore uses a multi-select.
   - `cleaning_jobs.est_hours` is an `integer > 0` (`0022`). `rate` is `numeric(10,2) >= 0`. `description` holds the Notes text.
5. `src/features/cleaners/pages/CompanyCleanerCreate.tsx` shows the pattern for a searchable Refine select whose label is built from two columns: `useSelect` with a function `optionLabel` plus an `onSearch` that returns an `or` filter. Without `onSearch`, search breaks (see plan T3C-F40).
6. `@refinedev/antd` `useSelect` returns `selectProps` (`options`, `showSearch`, `onSearch`, `filterOption: false`). Spreading them on antd `<Select>` gives a server-side search. `useSelect` accepts `filters` (permanent filters), `sorters`, `onSearch` and `queryOptions`.
7. Test pattern: `src/features/cleaners/pages/CompanyCleanerCreate.test.tsx` mocks `@refinedev/antd` (`Create`, `useSelect`) and drives antd selects with `userEvent.click(screen.getByLabelText(...))` then `userEvent.click(await screen.findByTitle('<option label>'))`.
8. `src/app/providers/accessControlProvider.ts` has a set `ADMIN_WRITE_ONLY` whose last entry is `'items',` (then `])`). `cleaning_jobs` is not in it, so a User would see the Create button even though the database refuses their insert (`app_permissions`: User reads only, `0022_cleaning_jobs.sql`). `accessControlProvider.test.ts` has three `it.each(['clients', 'contacts', 'cleaners', 'company_cleaners'])(` lines.
9. `usePreferredTimeZone()` (`src/features/cleaning-jobs/usePreferredTimeZone.ts`) returns `{ timeZone, isLoaded, save, isSaving }`. The list shows dates in this zone, so the picker will say which zone it means.
10. `dayjs` is a dependency. Prettier: no semicolons, single quotes, trailing commas, width 100.
11. `@/shared/ui/Card` and similar wrappers exist for antd typing under React 19; this plan does not need them.

## Decisions already made (do not reopen)

- Route `/cleaning-jobs/create`. Page `CleaningJobCreate` in `pages/`; the Client, Contact and Property fields are a component in `components/` so F46 can extend them.
- **Cleaning type is a multi-select** (at least one), because a job can have several types.
- **Company is required.** A client belongs to one company, so Company **filters the Client list**. Changing Company clears Client, Contact and Property. Choosing a Client clears Contact and Property. Client is not disabled; it lists all clients until a company is chosen.
- **Estimated hours is a whole number, at least 1** (database column is an integer).
- The date-time picker shows a hint with the user's preferred time zone. Converting to a timestamp is done in T3C-F48.
- The page has **no Save button** in this ticket (footer is empty). F48 adds it.
- The Create button is shown only to Admin and Super Admin: add `cleaning_jobs` to `ADMIN_WRITE_ONLY`.
- `@refinedev/core` `useList` is mocked in the page test now, because T3C-F47 will use it on this page.

**Open question (does not block):** should Company limit the cleaner list in F47? Not decided; F47 shows all cleaners.

## Out of scope

- Saving, cleaner assignment, new-client flow, edit or show screens, e2e tests, any migration.

## Steps

### Step 0: branch and baseline

```bash
git switch main
git switch -c feat/T3C-F45-F46-F47-F48-Create-Cleaning-Job
git status --short
```

**Expect:** no output from `git status --short` (an untracked `.claude/plans/` file is fine). If the branch name already exists, use `git switch` to it and stop if it has commits that are not yours.

```bash
pnpm vitest run src/features/cleaning-jobs src/app/providers
```

**Expect:** all test files pass, 0 failed.

### Phase 1: form types and helpers

#### Step 1: create `src/features/cleaning-jobs/createJobForm.ts`

```ts
import type { Dayjs } from 'dayjs'

/** What the Create Cleaning Job form holds. Every field starts empty. */
export interface CleaningJobFormValues {
  schedule?: Dayjs
  company_id?: string
  cleaning_type_ids?: string[]
  client_id?: string
  contact_id?: string
  property_id?: string
  est_hours?: number
  rate?: number
  notes?: string
}

/** A contact's name as shown in a select. */
export function contactLabel(contact: { first_name: string; last_name: string }): string {
  return `${contact.first_name} ${contact.last_name}`
}

/** A property's address as shown in a select. Blank parts are skipped. */
export function propertyLabel(property: {
  address_line_1: string
  address_line_2: string | null
  city: string
  province_state: string
}): string {
  return [property.address_line_1, property.address_line_2, property.city, property.province_state]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(', ')
}

/**
 * The fields that must be emptied when `changed` is edited, so a contact or property never belongs
 * to a different client than the one on screen. Pass the result to `form.setFieldsValue`.
 */
export function dependentFieldsToClear(
  changed: Partial<CleaningJobFormValues>,
): Partial<CleaningJobFormValues> {
  if ('company_id' in changed) {
    return { client_id: undefined, contact_id: undefined, property_id: undefined }
  }
  if ('client_id' in changed) {
    return { contact_id: undefined, property_id: undefined }
  }
  return {}
}
```

#### Step 2: create `src/features/cleaning-jobs/createJobForm.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import {
  contactLabel,
  dependentFieldsToClear,
  propertyLabel,
} from '@/features/cleaning-jobs/createJobForm'

describe('contactLabel', () => {
  it('joins first and last name', () => {
    expect(contactLabel({ first_name: 'Xavier', last_name: 'Ashby' })).toBe('Xavier Ashby')
  })
})

describe('propertyLabel', () => {
  it('joins the address parts', () => {
    expect(
      propertyLabel({
        address_line_1: '12 Maple Ridge Crescent',
        address_line_2: 'Unit 4',
        city: 'Edmonton',
        province_state: 'AB',
      }),
    ).toBe('12 Maple Ridge Crescent, Unit 4, Edmonton, AB')
  })

  it('skips a missing or blank second line', () => {
    expect(
      propertyLabel({
        address_line_1: '1 Main St',
        address_line_2: null,
        city: 'Calgary',
        province_state: 'AB',
      }),
    ).toBe('1 Main St, Calgary, AB')
    expect(
      propertyLabel({
        address_line_1: '1 Main St',
        address_line_2: '  ',
        city: 'Calgary',
        province_state: 'AB',
      }),
    ).toBe('1 Main St, Calgary, AB')
  })
})

describe('dependentFieldsToClear', () => {
  it('clears client, contact and property when the company changes', () => {
    expect(dependentFieldsToClear({ company_id: 'co1' })).toEqual({
      client_id: undefined,
      contact_id: undefined,
      property_id: undefined,
    })
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' })).sort()).toEqual([
      'client_id',
      'contact_id',
      'property_id',
    ])
  })

  it('clears contact and property, not the client, when the client changes', () => {
    expect(Object.keys(dependentFieldsToClear({ client_id: 'c1' })).sort()).toEqual([
      'contact_id',
      'property_id',
    ])
  })

  it('clears nothing for any other field', () => {
    expect(dependentFieldsToClear({ rate: 10 })).toEqual({})
    expect(dependentFieldsToClear({ contact_id: 'k1' })).toEqual({})
  })
})
```

**Gate:**

```bash
pnpm vitest run src/features/cleaning-jobs/createJobForm.test.ts
```

**Expect:** 1 file passed, 6 tests passed.

### Phase 2: the screen

#### Step 3: create `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx`

```tsx
import { useSelect } from '@refinedev/antd'
import { Form, Select, type FormInstance } from 'antd'
import {
  contactLabel,
  propertyLabel,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/createJobForm'
import type { Client, Contact, Tables } from '@/types/db'

interface Props {
  form: FormInstance<CleaningJobFormValues>
  /** The chosen company. When set, only that company's clients are listed. */
  companyId: string | undefined
}

/**
 * Client, Contact and Property. Contact and Property are disabled until a client is chosen, and
 * then list only that client's records.
 */
export function ClientContactPropertyFields({ form, companyId }: Props) {
  const clientId = Form.useWatch('client_id', form)

  const { selectProps: clientSelectProps } = useSelect<Client>({
    resource: 'clients',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    filters: companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [],
  })
  const { selectProps: contactSelectProps } = useSelect<Contact>({
    resource: 'contacts',
    optionLabel: contactLabel,
    optionValue: 'id',
    sorters: [{ field: 'last_name', order: 'asc' }],
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    queryOptions: { enabled: Boolean(clientId) },
    // The label is built from two columns, so Refine has no single field to search. Match either name.
    onSearch: (value) =>
      value
        ? [
            {
              operator: 'or',
              value: [
                { field: 'first_name', operator: 'contains', value },
                { field: 'last_name', operator: 'contains', value },
              ],
            },
          ]
        : [],
  })
  const { selectProps: propertySelectProps } = useSelect<Tables<'properties'>>({
    resource: 'properties',
    optionLabel: propertyLabel,
    optionValue: 'id',
    sorters: [{ field: 'address_line_1', order: 'asc' }],
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    queryOptions: { enabled: Boolean(clientId) },
    onSearch: (value) =>
      value ? [{ field: 'address_line_1', operator: 'contains', value }] : [],
  })

  return (
    <>
      <Form.Item
        label="Client"
        name="client_id"
        rules={[{ required: true, message: 'Choose a client' }]}
      >
        <Select {...clientSelectProps} placeholder="Search client by name" />
      </Form.Item>
      <Form.Item
        label="Contact"
        name="contact_id"
        rules={[{ required: true, message: 'Choose a contact' }]}
      >
        <Select
          {...contactSelectProps}
          disabled={!clientId}
          placeholder={clientId ? 'Search contact' : 'Choose a client first'}
        />
      </Form.Item>
      <Form.Item
        label="Property"
        name="property_id"
        rules={[{ required: true, message: 'Choose a property' }]}
      >
        <Select
          {...propertySelectProps}
          disabled={!clientId}
          placeholder={clientId ? 'Search property' : 'Choose a client first'}
        />
      </Form.Item>
    </>
  )
}
```

#### Step 4: create `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`

```tsx
import { Create, useSelect } from '@refinedev/antd'
import { DatePicker, Form, Input, InputNumber, Select } from 'antd'
import { ClientContactPropertyFields } from '@/features/cleaning-jobs/components/ClientContactPropertyFields'
import {
  dependentFieldsToClear,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/createJobForm'
import { usePreferredTimeZone } from '@/features/cleaning-jobs/usePreferredTimeZone'
import type { CleaningType, Company } from '@/types/db'

export function CleaningJobCreate() {
  const [form] = Form.useForm<CleaningJobFormValues>()
  const { timeZone } = usePreferredTimeZone()
  const companyId = Form.useWatch('company_id', form)
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
  })
  const { selectProps: cleaningTypeSelectProps } = useSelect<CleaningType>({
    resource: 'cleaning_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
  })

  return (
    // No Save button yet: saving arrives with T3C-F48.
    <Create resource="cleaning_jobs" title="Create cleaning job" footerButtons={<></>}>
      <Form
        form={form}
        layout="vertical"
        onValuesChange={(changed: Partial<CleaningJobFormValues>) => {
          // setFieldsValue does not call onValuesChange again, so this cannot loop.
          form.setFieldsValue(dependentFieldsToClear(changed))
        }}
      >
        <Form.Item
          label="Date and time"
          name="schedule"
          extra={`Times are in ${timeZone}.`}
          rules={[{ required: true, message: 'Choose the date and time' }]}
        >
          <DatePicker
            showTime={{ minuteStep: 15 }}
            format="ddd D MMM YYYY, h:mm A"
            style={{ width: '100%' }}
          />
        </Form.Item>
        <Form.Item
          label="Company"
          name="company_id"
          rules={[{ required: true, message: 'Choose a company' }]}
        >
          <Select {...companySelectProps} placeholder="Company" />
        </Form.Item>
        <Form.Item
          label="Cleaning type"
          name="cleaning_type_ids"
          rules={[{ required: true, message: 'Choose at least one cleaning type' }]}
        >
          <Select {...cleaningTypeSelectProps} mode="multiple" placeholder="Cleaning type" />
        </Form.Item>
        <ClientContactPropertyFields form={form} companyId={companyId} />
        <Form.Item
          label="Estimated hours"
          name="est_hours"
          rules={[{ required: true, type: 'number', min: 1, message: 'Enter at least 1 hour' }]}
        >
          <InputNumber min={1} precision={0} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          label="Rate (CAD)"
          name="rate"
          rules={[{ required: true, type: 'number', min: 0, message: 'Enter the rate' }]}
        >
          <InputNumber min={0} precision={2} prefix="$" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="Notes" name="notes" rules={[{ max: 2000, message: 'Keep it under 2000 characters' }]}>
          <Input.TextArea rows={3} placeholder="Optional" />
        </Form.Item>
      </Form>
    </Create>
  )
}
```

#### Step 5: create the page test `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'

const useSelect = vi.fn()

vi.mock('@refinedev/antd', () => ({
  Create: ({ children, title }: { children: ReactNode; title?: string }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
  useSelect: (args: unknown) => useSelect(args) as unknown,
}))
// Not used yet; T3C-F47 adds a cleaner list that reads through useList.
vi.mock('@refinedev/core', () => ({ useList: () => ({ result: { data: [] } }) }))
vi.mock('@/features/cleaning-jobs/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({
    timeZone: 'America/Edmonton',
    isLoaded: true,
    save: vi.fn(),
    isSaving: false,
  }),
}))

const OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Total Home Care', value: 'co2' },
  ],
  cleaning_types: [{ label: 'Deep', value: 'ct1' }],
  clients: [{ label: 'Xavier Ashby', value: 'cl1' }],
  contacts: [{ label: 'Pat Lee', value: 'k1' }],
  properties: [{ label: '12 Maple Ridge Crescent, Edmonton, AB', value: 'p1' }],
}

interface SelectArgs {
  resource: string
  filters?: unknown
  queryOptions?: { enabled?: boolean }
}

function lastArgsFor(resource: string): SelectArgs | undefined {
  return useSelect.mock.calls
    .map(([args]) => args as SelectArgs)
    .filter((args) => args.resource === resource)
    .at(-1)
}

beforeEach(() => {
  useSelect.mockImplementation((args: { resource: string }) => ({
    selectProps: { options: OPTIONS[args.resource] ?? [], showSearch: true },
  }))
})

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByLabelText(label))
  await userEvent.click(await screen.findByTitle(option))
}

describe('CleaningJobCreate', () => {
  it('shows every field and the time zone the date is in', () => {
    render(<CleaningJobCreate />)
    for (const label of [
      'Date and time',
      'Company',
      'Cleaning type',
      'Client',
      'Contact',
      'Property',
      'Estimated hours',
      'Rate (CAD)',
      'Notes',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    expect(screen.getByText('Times are in America/Edmonton.')).toBeInTheDocument()
  })

  it('starts with Contact and Property disabled and no Save button', () => {
    render(<CleaningJobCreate />)
    expect(screen.getByLabelText('Contact')).toBeDisabled()
    expect(screen.getByLabelText('Property')).toBeDisabled()
    expect(screen.getByLabelText('Client')).toBeEnabled()
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
  })

  it('enables Contact and Property once a client is chosen, and limits them to that client', async () => {
    render(<CleaningJobCreate />)
    await choose('Client', 'Xavier Ashby')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeEnabled()
    })
    expect(screen.getByLabelText('Property')).toBeEnabled()
    const expected = [{ field: 'client_id', operator: 'eq', value: 'cl1' }]
    expect(lastArgsFor('contacts')?.filters).toEqual(expected)
    expect(lastArgsFor('properties')?.filters).toEqual(expected)
    expect(lastArgsFor('contacts')?.queryOptions?.enabled).toBe(true)
  })

  it('does not load contacts or properties before a client is chosen', () => {
    render(<CleaningJobCreate />)
    expect(lastArgsFor('contacts')?.queryOptions?.enabled).toBe(false)
    expect(lastArgsFor('properties')?.queryOptions?.enabled).toBe(false)
  })

  it('lists only the clients of the chosen company', async () => {
    render(<CleaningJobCreate />)
    expect(lastArgsFor('clients')?.filters).toEqual([])
    await choose('Company', 'The Tidy Team')
    await vi.waitFor(() => {
      expect(lastArgsFor('clients')?.filters).toEqual([
        { field: 'company_id', operator: 'eq', value: 'co1' },
      ])
    })
  })

  it('clears the client and disables Contact and Property when the company changes', async () => {
    render(<CleaningJobCreate />)
    await choose('Company', 'The Tidy Team')
    await choose('Client', 'Xavier Ashby')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeEnabled()
    })
    await choose('Company', 'Total Home Care')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeDisabled()
    })
    expect(screen.getByLabelText('Property')).toBeDisabled()
  })
})
```

#### Step 6: register the route

Replace the **whole** file `src/features/cleaning-jobs/routes.tsx` with:

```tsx
import { CalendarOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'
import { CleaningJobList } from '@/features/cleaning-jobs/pages/CleaningJobList'

export const cleaningJobsFeature: FeatureModule = {
  resource: {
    name: 'cleaning_jobs',
    list: '/cleaning-jobs',
    create: '/cleaning-jobs/create',
    meta: { label: 'Cleaning Jobs', icon: <CalendarOutlined /> },
  },
  routes: (
    <Route path="/cleaning-jobs">
      <Route index element={<CleaningJobList />} />
      <Route path="create" element={<CleaningJobCreate />} />
    </Route>
  ),
}
```

#### Step 7: show the Create button on the list

In `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, find:

```tsx
    <List canCreate={false}>
```

Replace with:

```tsx
    <List>
```

**Gate (phase 2):**

```bash
pnpm vitest run src/features/cleaning-jobs
```

**Expect:** all files pass, 0 failed. `CleaningJobCreate.test.tsx` shows 6 passed.

```bash
pnpm exec prettier --write src/features/cleaning-jobs/createJobForm.ts src/features/cleaning-jobs/createJobForm.test.ts src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx src/features/cleaning-jobs/pages/CleaningJobCreate.tsx src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx src/features/cleaning-jobs/routes.tsx
pnpm exec eslint src/features/cleaning-jobs && pnpm typecheck
```

**Expect:** Prettier lists the files; ESLint prints nothing; `tsc -b` exits 0. If `tsc` rejects `footerButtons={<></>}`, `useSelect` options or `showTime`, **stop and report** the exact error.

**Commit points:** after Step 2 (commit 1), after Step 4 (commit 2), Step 5 (commit 3), Steps 6 and 7 (commit 4). See the commit list.

### Phase 3: only Admins see Create

#### Step 8: add the resource to the admin-only set

In `src/app/providers/accessControlProvider.ts`, find:

```ts
  'items',
])
```

Replace with:

```ts
  'items',
  'cleaning_jobs',
])
```

#### Step 9: extend the access tests

In `src/app/providers/accessControlProvider.test.ts` replace **every** occurrence (there are 3) of:

```ts
it.each(['clients', 'contacts', 'cleaners', 'company_cleaners'])(
```

with:

```ts
it.each(['clients', 'contacts', 'cleaners', 'company_cleaners', 'cleaning_jobs'])(
```

**Gate:**

```bash
pnpm exec prettier --write src/app/providers/accessControlProvider.ts src/app/providers/accessControlProvider.test.ts
pnpm vitest run src/app/providers
```

**Expect:** all pass, 0 failed (3 more cases than before, one per `it.each`).

### Phase 4: full checks

```bash
pnpm lint && pnpm typecheck && pnpm test
```

**Expect:** ESLint clean, `tsc -b` exits 0, vitest 0 failed.

```bash
pnpm exec prettier --check src/features/cleaning-jobs src/app/providers
```

**Expect:** `All matched files use Prettier code style!`

**Manual look (does not gate commits):** `pnpm db:start && pnpm dev`, sign in as `admin@example.com`, open `/cleaning-jobs`. Check: a **Create** button shows; clicking it opens the form; Contact and Property are disabled; picking a client enables them and lists only that client's contacts and properties. Sign in as `user@example.com`: no Create button. Report any miss; do not restyle on your own.

## Rollback

Code only, no migration. If the branch was never pushed: `git switch main && git branch -D feat/T3C-F45-F46-F47-F48-Create-Cleaning-Job`. If pushed, `git revert` the commits.

## Conventional commits

Branch: `feat/T3C-F45-F46-F47-F48-Create-Cleaning-Job` (one branch for the four tickets, one commit group per ticket, in plan order).

1. `feat(web): add create cleaning job form helpers`
   Stage: `src/features/cleaning-jobs/createJobForm.ts`, `src/features/cleaning-jobs/createJobForm.test.ts`
   Footer: `Refs: T3C-F45`, then `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
2. `feat(web): add the create cleaning job screen`
   Stage: `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx`, `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`, `src/features/cleaning-jobs/routes.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.tsx`
   Body: `Contact and Property stay disabled until a client is chosen.`
   Footer: `Refs: T3C-F45`, then the `Co-Authored-By` line.
3. `test(web): cover the create cleaning job screen`
   Stage: `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`
   Footer: `Refs: T3C-F45`, then the `Co-Authored-By` line.
4. `feat(web): show Create cleaning job to admins only`
   Stage: `src/app/providers/accessControlProvider.ts`, `src/app/providers/accessControlProvider.test.ts`
   Footer: `Refs: T3C-F45`, then the `Co-Authored-By` line.
5. `docs(plans): add the T3C-F45 plan`
   Stage: `.claude/plans/T3C-F45-Create-Cleaning-Job-Existing-Clients.md`
   Footer: `Refs: T3C-F45`, then the `Co-Authored-By` line.

Commit 2 builds only after Step 3 and 4 and 6 and 7 exist; the page test (commit 3) is a separate commit that follows. The suites are green at every commit because the test file arrives after the code it covers.

PR title (for the whole branch, set when F48 is done): `feat(web): create cleaning jobs from the Cleaning Jobs screen`
