# T3C-F47 Assign cleaners on the Create Cleaning Job screen

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Stage explicit paths only.

> **Branching for the Create Cleaning Job tickets: one ticket, one branch, one PR, in order F45 → F46 → F47 → F48.** Each branch is cut from `main` after the previous ticket's PR is merged.
> **This plan REQUIRES T3C-F45 and T3C-F46 to be done first** (`.claude/plans/T3C-F45-Create-Cleaning-Job-Existing-Clients.md` and `.claude/plans/T3C-F46-Create-Cleaning-Job-New-Clients.md`). Step 0 checks. If the check fails, **stop and report**; do not write the missing files yourself.
> T3C-F48 needs this plan done before it starts.

## Why

Source: ticket T3C-F47, Cleaning Jobs, "Create Screen (Assign Cleaners)", High, depends on T3C-F46.

> As operations, I want to optionally assign one or more cleaners of the selected company to a cleaning job, so staff can be attached now or later.

1. An **Assign cleaners** section shows two lists side by side: **Available** and **Assigned**.
2. Each item shows the cleaner's full name.
3. A search bar narrows the Available list by name.
4. The user moves a cleaner between the lists. Available never shows a cleaner who is already Assigned.
5. Assigning is **optional**: the form is valid with nobody assigned, and the Assigned list says "No cleaners assigned yet".
6. **Only cleaners who work for the selected company are listed** (from the `company_cleaners` links). Until a company is chosen, Available says "Choose a company first". Changing the company clears the assigned cleaners, because they may not work for the new one.

Out of scope: filters (by availability, skill or company; they come in a later ticket), conflict checking, saving (T3C-F48), assigning after the job exists.

## Facts (verified 2026-12-01, after T3C-F45 and T3C-F46 were merged to `main`)

Facts 1 and 2 describe what the earlier plans create. Step 0 checks them.

1. After T3C-F46, `src/features/cleaning-jobs/createJobForm.ts` exports `CleaningJobFormValues` (its last fields are `est_hours?: number`, `rate?: number`, `notes?: string`), `contactLabel`, `propertyLabel`, `newPropertyAddress`, `newPropertyMapUrl` and `dependentFieldsToClear`. The line `/** A contact's name and phone number as shown in a select. The number is skipped when blank. */` (directly above `contactLabel`) appears once. The block

   ```ts
     rate?: number
     notes?: string
   }
   ```

   appears once.
2. After T3C-F45, `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx` contains these lines, each exactly once:

   ```tsx
   import { ClientContactPropertyFields } from '@/features/cleaning-jobs/components/ClientContactPropertyFields'
   ```

   ```tsx
           <ClientContactPropertyFields form={form} companyId={companyId} />
   ```

3. `src/features/cleaning-jobs/createJobForm.test.ts` (as replaced by T3C-F46) starts its import with `import {\n  contactLabel,` and contains `describe('propertyLabel', () => {` once.
4. `cleaners (id, first_name, middle_name null, last_name)` (`supabase/migrations/0009_cleaners.sql`). The list page shows a cleaner's full name as first, middle, last with blanks skipped (the same as the database function `get_cleaners_for_cleaning_job_id`).
5. `company_cleaners (id, cleaner_id, company_id)` links a cleaner to each company they work for, unique per pair (`supabase/migrations/0010_company_cleaners.sql`). `CleanerList.tsx` embeds related rows with `meta: { select: '*, company_cleaners(id, company_id, companies(name, color_motif))' }`. This plan embeds the other way: it loads `company_cleaners` rows filtered by `company_id`, with `meta: { select: 'cleaner_id, cleaners(id, first_name, middle_name, last_name)' }`, so each row carries its cleaner. `CleaningJobFilterBar.tsx` reads `useList(...).result.data` as an array (it is `[]` when nothing is loaded).
6. antd `Transfer` has two lists ("source" and "target"), `targetKeys` (the Assigned keys), `onChange(nextTargetKeys)`, `showSearch`, `filterOption`, `titles`, `operations` (text for the two move buttons) and `locale.notFoundContent` (an array: left text, right text). Its search box shows on **both** lists.
7. T3C-F45's and T3C-F46's page tests already mock `@refinedev/core` with `useList: () => ({ result: { data: [] } })`, so the page still renders in those tests after this plan adds a `useList` call.
8. `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx` is not wired to submit yet; `cleaner_ids` is collected in the form only. T3C-F48 sends it.
9. `dependentFieldsToClear` in `createJobForm.ts` (after T3C-F46) has a company branch that starts `if ('company_id' in changed) {` and then `const cleared = { client_id: undefined, contact_id: undefined, property_id: undefined }`. It returns `cleared` when `current.new_client !== undefined`, otherwise `{ ...cleared, new_contact: undefined, new_property: undefined }`. Step 2b edits the `cleared` line.

## Decisions already made (do not reopen)

- Use antd `Transfer`. It gives the two side-by-side lists, search and move buttons.
- The search box appears on both lists (a limit of `Transfer`); filters come later, as the ticket says.
- The form value is `cleaner_ids: string[]` (cleaner ids). No validation rule: it may be empty.
- **The list depends on the Company field.** Available shows only the cleaners linked to the chosen company in `company_cleaners`, sorted by last name. With no company chosen nothing is loaded and the list says "Choose a company first"; with a company that has no cleaners it says "No cleaners work for this company".
- Changing the Company clears `cleaner_ids` (added to the company branch of `dependentFieldsToClear`).
- The form has one Company field, so the list follows that one company.
- The move buttons read **Add** and **Remove**.
- Full-name helper `cleanerLabel` goes in `createJobForm.ts`.

**Open question (does not block):** T3C-F48 also makes the database reject a cleaner who does not work for the job's company. This plan does only the screen.

## Out of scope

- Filters, availability or conflict checks, a per-job cleaner limit, saving, migrations, e2e tests.

## Steps

### Step 0: check the earlier plans are done

```bash
git switch main
git log main --oneline --grep="Refs: T3C-F46" | wc -l
git switch -c feat/T3C-F47-Create-Cleaning-Job-Assign-Cleaners
git branch --show-current
grep -q "new_client" src/features/cleaning-jobs/createJobForm.ts && echo "F46 ok"
test -f src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx && echo "F46 test ok"
test -f src/features/cleaning-jobs/pages/CleaningJobCreate.tsx && echo "F45 ok"
pnpm vitest run src/features/cleaning-jobs
```

**Expect:** the `grep` count is `1` or more (F46 is merged to `main`), branch `feat/T3C-F47-Create-Cleaning-Job-Assign-Cleaners`; the output lines `F46 ok`, `F46 test ok`, `F45 ok`; vitest 0 failed.

### Phase 1: helper and component

#### Step 1: add the form value

In `src/features/cleaning-jobs/createJobForm.ts`, find:

```ts
  rate?: number
  notes?: string
}
```

Replace with:

```ts
  rate?: number
  notes?: string
  /** Optional. The ids of the cleaners assigned to the job. */
  cleaner_ids?: string[]
}
```

#### Step 2: add the full-name helper

In the same file, find:

```ts
/** A contact's name and phone number as shown in a select. The number is skipped when blank. */
```

Replace with:

```ts
/** A cleaner's full name: first, middle and last, with a missing middle name skipped. */
export function cleanerLabel(cleaner: {
  first_name: string
  middle_name: string | null
  last_name: string
}): string {
  return [cleaner.first_name, cleaner.middle_name, cleaner.last_name]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(' ')
}

/** A contact's name and phone number as shown in a select. The number is skipped when blank. */
```

#### Step 2b: clear the assigned cleaners when the company changes

In `src/features/cleaning-jobs/createJobForm.ts`, find:

```ts
  if ('company_id' in changed) {
    const cleared = { client_id: undefined, contact_id: undefined, property_id: undefined }
```

Replace with:

```ts
  if ('company_id' in changed) {
    const cleared = {
      client_id: undefined,
      contact_id: undefined,
      property_id: undefined,
      cleaner_ids: undefined,
    }
```

The rest of the branch is unchanged: it still returns `cleared` in new-client mode, and otherwise `{ ...cleared, new_contact: undefined, new_property: undefined }`. Both now clear `cleaner_ids`.

#### Step 3: test the helper

In `src/features/cleaning-jobs/createJobForm.test.ts`:

(a) Find:

```ts
import {
  contactLabel,
```

Replace with:

```ts
import {
  cleanerLabel,
  contactLabel,
```

(b) Find:

```ts
describe('propertyLabel', () => {
```

Replace with:

```ts
describe('cleanerLabel', () => {
  it('joins first, middle and last name', () => {
    expect(cleanerLabel({ first_name: 'Amy', middle_name: 'Lee', last_name: 'Brown' })).toBe(
      'Amy Lee Brown',
    )
  })

  it('skips a missing or blank middle name', () => {
    expect(cleanerLabel({ first_name: 'Zed', middle_name: null, last_name: 'Adams' })).toBe(
      'Zed Adams',
    )
    expect(cleanerLabel({ first_name: 'Zed', middle_name: ' ', last_name: 'Adams' })).toBe(
      'Zed Adams',
    )
  })
})

describe('propertyLabel', () => {
```

(c) The three company-change tests in `describe('dependentFieldsToClear', ...)` each gain `'cleaner_ids'` as the first expected key (it sorts first). Find (all three, exact):

```ts
  it('clears client, contact, property and any typed-in contact or property when the company changes', () => {
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' }, {})).sort()).toEqual([
      'client_id',
      'contact_id',
      'new_contact',
      'new_property',
      'property_id',
    ])
  })

  it('also clears a typed-in new contact and property when the company changes under an existing client', () => {
    const current = { client_id: 'c1', new_contact: { first_name: 'Pat' }, new_property: {} }
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' }, current)).sort()).toEqual([
      'client_id',
      'contact_id',
      'new_contact',
      'new_property',
      'property_id',
    ])
  })

  it('keeps the typed-in new client when the company changes in new-client mode', () => {
    const current = { new_client: { first_name: 'Acme' }, new_contact: { contact_no: '1' } }
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' }, current)).sort()).toEqual([
      'client_id',
      'contact_id',
      'property_id',
    ])
  })
```

Replace with (same three tests, `cleaner_ids` added first; titles changed where the cleaners now clear too):

```ts
  it('clears client, contact, property, assigned cleaners and any typed-in contact or property when the company changes', () => {
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' }, {})).sort()).toEqual([
      'cleaner_ids',
      'client_id',
      'contact_id',
      'new_contact',
      'new_property',
      'property_id',
    ])
  })

  it('also clears a typed-in new contact and property when the company changes under an existing client', () => {
    const current = { client_id: 'c1', new_contact: { first_name: 'Pat' }, new_property: {} }
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' }, current)).sort()).toEqual([
      'cleaner_ids',
      'client_id',
      'contact_id',
      'new_contact',
      'new_property',
      'property_id',
    ])
  })

  it('keeps the typed-in new client when the company changes in new-client mode', () => {
    const current = { new_client: { first_name: 'Acme' }, new_contact: { contact_no: '1' } }
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' }, current)).sort()).toEqual([
      'cleaner_ids',
      'client_id',
      'contact_id',
      'property_id',
    ])
  })
```

The Step 3 Expect (19 tests) is unchanged: these are edits, not new tests.

**Gate:**

```bash
pnpm vitest run src/features/cleaning-jobs/createJobForm.test.ts
```

**Expect:** 1 file passed, 19 tests passed (17 from T3C-F46 plus 2).

**Commit 1.**

#### Step 4: create `src/features/cleaning-jobs/components/CleanerAssignment.tsx`

```tsx
import { useList } from '@refinedev/core'
import { Transfer } from 'antd'
import { cleanerLabel } from '@/features/cleaning-jobs/createJobForm'
import type { Cleaner } from '@/types/db'

interface Props {
  /** The ids of the assigned cleaners. Form.Item passes this in. */
  value?: string[]
  onChange?: (value: string[]) => void
  /** The chosen company. Only cleaners who work for it are listed; with none, nobody is. */
  companyId?: string
}

/** A company_cleaners row with the cleaner it links to. */
type CompanyCleanerLink = { cleaner_id: string; cleaners: Cleaner | null }

/**
 * Two lists side by side: the cleaners who can be assigned (Available) and the ones who are
 * (Assigned). Only cleaners who work for the chosen company are offered. Moving a cleaner changes
 * the form value. Search narrows a list by name; filters by availability or skill come in a later
 * ticket.
 */
export function CleanerAssignment({ value = [], onChange, companyId }: Props) {
  // The chosen company's cleaners: its company_cleaners links, each with the cleaner embedded.
  // Loaded once (no paging); search runs in the browser. Nothing is loaded until a company is chosen.
  const { result } = useList<CompanyCleanerLink>({
    resource: 'company_cleaners',
    pagination: { mode: 'off' },
    filters: companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [],
    meta: { select: 'cleaner_id, cleaners(id, first_name, middle_name, last_name)' },
    queryOptions: { enabled: Boolean(companyId) },
  })
  const cleaners = companyId
    ? result.data
        .flatMap((link) => (link.cleaners ? [link.cleaners] : []))
        .sort(
          (a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name),
        )
    : []
  const dataSource = cleaners.map((cleaner) => ({
    key: cleaner.id,
    title: cleanerLabel(cleaner),
  }))

  return (
    <Transfer
      dataSource={dataSource}
      targetKeys={value}
      onChange={(nextTargetKeys) => {
        onChange?.(nextTargetKeys.map(String))
      }}
      showSearch
      filterOption={(input, item) =>
        (item.title ?? '').toLowerCase().includes(input.trim().toLowerCase())
      }
      render={(item) => item.title ?? ''}
      titles={['Available', 'Assigned']}
      operations={['Add', 'Remove']}
      listStyle={{ width: '100%', minHeight: 280 }}
      locale={{
        searchPlaceholder: 'Search cleaners',
        notFoundContent: [
          companyId ? 'No cleaners work for this company' : 'Choose a company first',
          'No cleaners assigned yet',
        ],
      }}
    />
  )
}
```

#### Step 5: create `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerAssignment } from '@/features/cleaning-jobs/components/CleanerAssignment'

const useList = vi.fn()

vi.mock('@refinedev/core', () => ({ useList: (args: unknown) => useList(args) as unknown }))

// Brown is listed before Adams, to check the list is sorted by last name.
beforeEach(() => {
  useList.mockReturnValue({
    result: {
      data: [
        {
          cleaner_id: 'k2',
          cleaners: { id: 'k2', first_name: 'Amy', middle_name: 'Lee', last_name: 'Brown' },
        },
        {
          cleaner_id: 'k1',
          cleaners: { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
        },
      ],
    },
  })
})

function Harness({
  initial = [],
  onChange,
}: {
  initial?: string[]
  onChange: (value: string[]) => void
}) {
  const [value, setValue] = useState<string[]>(initial)
  return (
    <CleanerAssignment
      companyId="co1"
      value={value}
      onChange={(next) => {
        setValue(next)
        onChange(next)
      }}
    />
  )
}

describe('CleanerAssignment', () => {
  it("asks for the chosen company's cleaners", () => {
    render(<CleanerAssignment companyId="co1" />)
    expect(useList).toHaveBeenCalledWith({
      resource: 'company_cleaners',
      pagination: { mode: 'off' },
      filters: [{ field: 'company_id', operator: 'eq', value: 'co1' }],
      meta: { select: 'cleaner_id, cleaners(id, first_name, middle_name, last_name)' },
      queryOptions: { enabled: true },
    })
  })

  it('loads nobody and says to choose a company first when no company is chosen', () => {
    render(<CleanerAssignment />)
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({ filters: [], queryOptions: { enabled: false } }),
    )
    expect(screen.getByText('Choose a company first')).toBeInTheDocument()
    expect(screen.queryByText('Zed Adams')).not.toBeInTheDocument()
  })

  it('shows two lists, each cleaner by full name sorted by last name, and says when nobody is assigned', () => {
    render(<CleanerAssignment companyId="co1" />)
    expect(screen.getByText('Available')).toBeInTheDocument()
    expect(screen.getByText('Assigned')).toBeInTheDocument()
    expect(screen.getAllByText(/Adams|Brown/).map((item) => item.textContent)).toEqual([
      'Zed Adams',
      'Amy Lee Brown',
    ])
    expect(screen.getByText('No cleaners assigned yet')).toBeInTheDocument()
  })

  it('skips a link whose cleaner is not readable', () => {
    useList.mockReturnValue({
      result: {
        data: [
          { cleaner_id: 'k9', cleaners: null },
          {
            cleaner_id: 'k1',
            cleaners: { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
          },
        ],
      },
    })
    render(<CleanerAssignment companyId="co1" />)
    expect(screen.getByText('Zed Adams')).toBeInTheDocument()
  })

  it('narrows the available list by name', async () => {
    render(<CleanerAssignment companyId="co1" />)
    const [availableSearch] = screen.getAllByPlaceholderText('Search cleaners')
    await userEvent.type(availableSearch as HTMLElement, 'amy')
    expect(screen.getByText('Amy Lee Brown')).toBeInTheDocument()
    expect(screen.queryByText('Zed Adams')).not.toBeInTheDocument()
  })

  it('moves a cleaner to Assigned and reports the ids', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await userEvent.click(screen.getByText('Zed Adams'))
    await userEvent.click(screen.getByRole('button', { name: /Add/ }))
    expect(onChange).toHaveBeenLastCalledWith(['k1'])
    // Zed left the Available list, so the name shows once, in the Assigned list.
    expect(screen.getAllByText('Zed Adams')).toHaveLength(1)
    expect(screen.queryByText('No cleaners assigned yet')).not.toBeInTheDocument()
  })

  it('moves a cleaner back to Available', async () => {
    const onChange = vi.fn()
    render(<Harness initial={['k1']} onChange={onChange} />)
    await userEvent.click(screen.getByText('Zed Adams'))
    await userEvent.click(screen.getByRole('button', { name: /Remove/ }))
    expect(onChange).toHaveBeenLastCalledWith([])
    expect(screen.getByText('No cleaners assigned yet')).toBeInTheDocument()
  })
})
```

**Gate:**

```bash
pnpm exec prettier --write src/features/cleaning-jobs/createJobForm.ts src/features/cleaning-jobs/createJobForm.test.ts src/features/cleaning-jobs/components/CleanerAssignment.tsx src/features/cleaning-jobs/components/CleanerAssignment.test.tsx
pnpm vitest run src/features/cleaning-jobs/components/CleanerAssignment.test.tsx
```

**Expect:** 1 file passed, 7 tests passed.

If a Transfer test fails (for example the item text cannot be clicked, or no button is named `Add`), **stop and report** the failing test and the DOM text vitest prints. Do not change the component to make it pass.

```bash
pnpm exec eslint src/features/cleaning-jobs && pnpm typecheck
```

**Expect:** ESLint prints nothing; `tsc -b` exits 0. If `tsc` rejects a `Transfer` prop type (`filterOption`, `render`, `onChange`, `locale`), **stop and report** the exact error.

**Commit 2 (component), commit 3 (test).**

### Phase 2: put it on the page

#### Step 6: import the component

In `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`, find:

```tsx
import { ClientContactPropertyFields } from '@/features/cleaning-jobs/components/ClientContactPropertyFields'
```

Replace with:

```tsx
import { CleanerAssignment } from '@/features/cleaning-jobs/components/CleanerAssignment'
import { ClientContactPropertyFields } from '@/features/cleaning-jobs/components/ClientContactPropertyFields'
```

#### Step 7: render it as its own section at the end of the form

Placement (decided after consulting a second model, then revised): the cleaners section sits in a right-hand column at `xxl` (1600px and up), beside the form sections, in a sticky wrapper. Below `xxl` the page stacks as before: form sections, then the "Cleaners (optional)" section last. The form cap is `maxWidth: 1600`. The code in the page is the source of truth: the form sections are `<Col xs={24} xxl={15}>`, and the cleaners section is `<Col xs={24} xxl={9}><div style={{ position: 'sticky', top: 24 }}>`. The `extra` text names the chosen company, or says to choose one first. The step below shows the earlier stacked version; the page now uses the two-column structure.

In the same file, find (the end of the Job details row and the form):

```tsx
              <Input.TextArea rows={3} placeholder="Optional" />
            </Form.Item>
          </Col>
        </Row>
      </Form>
```

Replace with:

```tsx
              <Input.TextArea rows={3} placeholder="Optional" />
            </Form.Item>
          </Col>
        </Row>

        <Divider orientation="left" orientationMargin={0}>
          Cleaners (optional)
        </Divider>
        <Row gutter={[24, 0]}>
          <Col span={24}>
            <Form.Item
              label="Assign cleaners"
              name="cleaner_ids"
              extra={
                companyName
                  ? `Shows the cleaners who work for ${companyName}.`
                  : 'Choose a company first.'
              }
            >
              <CleanerAssignment companyId={companyId} />
            </Form.Item>
          </Col>
        </Row>
      </Form>
```

Also add, after the `const companyId = Form.useWatch('company_id', form)` block (after the `useSelect` for companies), the company name lookup. Find `  const { selectProps: cleaningTypeSelectProps } = useSelect<CleaningType>({` and replace it with:

```tsx
  // The chosen company's name for the cleaners hint; empty until a company is chosen.
  const companyLabel = companySelectProps.options?.find(
    (option) => option.value === companyId,
  )?.label
  const companyName = typeof companyLabel === 'string' ? companyLabel : undefined
  const { selectProps: cleaningTypeSelectProps } = useSelect<CleaningType>({
```

#### Step 8: a page test for the new section

Create `src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx`:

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
vi.mock('@refinedev/core', () => ({
  // The client, contact and property selects read through useInfiniteList; none is needed here.
  useInfiniteList: () => ({
    query: {
      data: { pages: [{ data: [] }] },
      hasNextPage: false,
      isFetchingNextPage: false,
      isFetching: false,
      fetchNextPage: vi.fn(),
    },
  }),
  useList: () => ({
    result: {
      data: [
        {
          cleaner_id: 'k1',
          cleaners: { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
        },
      ],
    },
  }),
}))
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

describe('CleaningJobCreate: assign cleaners', () => {
  it('asks to choose a company first and lists no cleaners until one is chosen', () => {
    render(<CleaningJobCreate />)
    expect(screen.getByText('Assign cleaners')).toBeInTheDocument()
    expect(screen.getByText('Choose a company first')).toBeInTheDocument()
    expect(screen.queryByText('Zed Adams')).not.toBeInTheDocument()
  })

  it("lists the chosen company's cleaners, with nobody assigned at first", async () => {
    render(<CleaningJobCreate />)
    await choose('Company', 'The Tidy Team')
    expect(await screen.findByText('Zed Adams')).toBeInTheDocument()
    expect(screen.getByText('No cleaners assigned yet')).toBeInTheDocument()
  })

  it('clears the assigned cleaners when the company changes', async () => {
    render(<CleaningJobCreate />)
    await choose('Company', 'The Tidy Team')
    await userEvent.click(await screen.findByText('Zed Adams'))
    await userEvent.click(screen.getByRole('button', { name: /Add/ }))
    expect(screen.queryByText('No cleaners assigned yet')).not.toBeInTheDocument()

    await choose('Company', 'Total Home Care')
    expect(await screen.findByText('No cleaners assigned yet')).toBeInTheDocument()
  })
})
```

**Gate:**

```bash
pnpm exec prettier --write src/features/cleaning-jobs/pages/CleaningJobCreate.tsx src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx
pnpm vitest run src/features/cleaning-jobs
```

**Expect:** all files pass, 0 failed. `CleaningJobCreate.test.tsx` 8 passed and `CleaningJobCreate.newClient.test.tsx` 9 passed (unchanged), `CleaningJobCreate.cleaners.test.tsx` 3 passed. (The page test needs the `useInfiniteList` mock above: the client, contact and property selects use it, and the first run without it failed with "No useInfiniteList export".)

**Commit 4 (page), commit 5 (test).**

### Phase 3: full checks

```bash
pnpm lint && pnpm typecheck && pnpm test
pnpm exec prettier --check src/features/cleaning-jobs
```

**Expect:** ESLint clean, `tsc -b` exits 0, vitest 0 failed with 15 files and 128 tests passed (baseline before this plan: 13 files, 116 tests), `All matched files use Prettier code style!`.

**Manual look (does not gate commits):** `pnpm db:start && pnpm dev`, open `/cleaning-jobs/create` as `admin@example.com`. Check: the **Assign cleaners** section says "Choose a company first" until a company is picked, then lists only that company's cleaners (change the company and the assigned cleaners clear); it shows Available and Assigned; clicking a cleaner then **Add** moves them; typing in the search box narrows the list; **Remove** moves them back; the Assigned list says "No cleaners assigned yet" when empty.

## Rollback

Code only, no migration. Revert this plan's commits (`git revert`), or delete the unpushed branch and cut it again from `main`.

## Conventional commits

Own branch: `feat/T3C-F47-Create-Cleaning-Job-Assign-Cleaners`, cut from `main` after T3C-F46 is merged. One PR for this ticket. Commit 1 pairs a small code change with its test; AGENTS.md allows squashing such a pair, so either keep them in one commit or split them.

1. `feat(web): add cleaner ids and full name helper to the create job form`
   Stage: `src/features/cleaning-jobs/createJobForm.ts`, `src/features/cleaning-jobs/createJobForm.test.ts`
   Footer: `Refs: T3C-F47`, then `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`
2. `feat(web): add the cleaner assignment lists`
   Stage: `src/features/cleaning-jobs/components/CleanerAssignment.tsx`
   Footer: `Refs: T3C-F47`, then the `Co-Authored-By` line.
3. `test(web): cover the cleaner assignment lists`
   Stage: `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx`
   Footer: `Refs: T3C-F47`, then the `Co-Authored-By` line.
4. `feat(web): assign cleaners on the create cleaning job screen`
   Stage: `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`
   Footer: `Refs: T3C-F47`, then the `Co-Authored-By` line.
5. `test(web): cover assigning cleaners on the create job screen`
   Stage: `src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx`
   Footer: `Refs: T3C-F47`, then the `Co-Authored-By` line.
6. `docs(plans): add the T3C-F47 plan`
   Stage: `.claude/plans/T3C-F47-Create-Cleaning-Job-Assign-Cleaners.md`
   Footer: `Refs: T3C-F47`, then the `Co-Authored-By` line.
