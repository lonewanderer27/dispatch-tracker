# T3C-F54 Show preferred cleaners in the clients list

> **Status: PENDING REVIEW.** Not approved for implementation until the owner removes this line.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- T3C-F54: "As a dispatcher, I want to see each client's preferred cleaners in the clients list, so that I know who to send without opening the client."
- Depends on T3C-B17 (table) and T3C-B33 (seed data to see it working).

## Facts (verified 2026-12-03)

1. T3C-B17 must be merged: `0048_preferred_cleaners.sql` exists and `src/types/database.types.ts` has `preferred_cleaners`. If not, **stop and report**.
2. `src/features/clients/pages/ClientList.tsx` uses refine `useTable<ClientRow, HttpError, SearchValues>` with `syncWithLocation: true`, `meta: { select: '*, companies(name, color_motif)' }`, initial sort `name asc`, and columns Name (sortable), Company (`CompanyTag`), Actions. It is the only user of `ClientRow` besides its test.
3. `src/types/db.ts` has `export type ClientRow = Client & { companies: { name: string; color_motif: string } | null }` and `export type Cleaner = Tables<'cleaners'>`.
4. `src/features/clients/pages/ClientList.test.tsx` mocks `@refinedev/antd` (`List`, `EditButton`, `DeleteButton`, `useTable`), has `rows: ClientRow[]` (Xavier Ashby, Yara Bexley) and a test that asserts `meta: { select: '*, companies(name, color_motif)' }` exactly.
5. `cleanerLabel` (full name, skipping a blank middle name) lives in `src/features/cleaning-jobs/utils/createJobForm.ts` (the function and its doc comment, directly after `export const FIELD_COL = ...`) with its tests in `createJobForm.test.ts` (import line `  cleanerLabel,` and the `describe('cleanerLabel', ...)` block). `CleanerAssignment.tsx` imports it from there. A feature may not import another feature, so it must move to `src/shared/cleaner/` for the clients feature to use it.
6. `src/shared/cleaner/cleanerOrder.ts` exports `compareCleaners` (first name, then last name).
7. Components of a feature go in `src/features/<feature>/components/` with a test beside them; `src/features/clients/` has `pages/` and `routes.tsx` only today.
8. Seed data (T3C-B33): Harbour Build Pty Ltd has 4 preferred cleaners, Parker Bexley 2, Drew Stanhope 1, the rest none.
9. PostgREST embeds `preferred_cleaners` under `clients` through the foreign key `preferred_cleaners.client_id`, and `cleaners` under it through `cleaner_id`.

## Decisions already made (do not reopen)

- One new column "Preferred cleaners", placed between Company and Actions. Not sortable.
- Each cleaner is a plain (uncoloured) antd `Tag` with the full name from `cleanerLabel`, in `compareCleaners` order.
- No preferred cleaners: the cell shows `-`.
- More than 3: show the first 3 tags, then a `+N` tag; hovering `+N` shows a tooltip listing the rest, comma separated.
- The data comes in the same request as the client rows: `meta.select` becomes `'*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name))'`. No request per row.
- A link whose `cleaners` is null (a cleaner the viewer cannot read) is skipped.
- Read-only, for every role that can open Clients. Search still matches the client name only. No filter or sort by preferred cleaner.
- `cleanerLabel` and its tests move to `src/shared/cleaner/cleanerLabel.ts` (new, with its test); `createJobForm.ts` no longer exports it.
- New type `ClientListRow` in `src/types/db.ts`; `ClientRow` is unchanged.

## Out of scope

- Editing preferred cleaners, filtering or sorting by them, the create job picker (T3C-F53), any database change.

## Steps

### Step 0: Preconditions

```bash
git status --short && git branch --show-current && grep -c "preferred_cleaners" src/types/database.types.ts && grep -n "export function cleanerLabel" src/features/cleaning-jobs/utils/createJobForm.ts && pnpm exec vitest run src/features/clients src/features/cleaning-jobs/utils
```

Expect: only `deno.lock` modified; a number of 3 or more; one line for `cleanerLabel`; the tests pass. Otherwise **stop and report**. Then `git switch -c feat/T3C-F54-Clients-List-Preferred-Cleaners`.

### Step 1: Move `cleanerLabel` to shared

1. Create `src/shared/cleaner/cleanerLabel.ts` (new, in full):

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
```

2. Create `src/shared/cleaner/cleanerLabel.test.ts` (new, in full):

```ts
import { describe, expect, it } from 'vitest'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'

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
```

3. Edit `src/features/cleaning-jobs/utils/createJobForm.ts`. Find (exact, including the trailing blank line) and replace with nothing:

```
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

```

4. Edit `src/features/cleaning-jobs/utils/createJobForm.test.ts`:
   - Find `  cleanerLabel,\n` (the line `  cleanerLabel,` in the import list) and replace with nothing.
   - Find and delete the whole block from `describe('cleanerLabel', () => {` to its closing `})`, plus one following blank line (the block is the two `it` tests shown in sub-step 2, with the same bodies).

5. Edit `src/features/cleaning-jobs/components/CleanerAssignment.tsx`. Find `import { cleanerLabel } from '@/features/cleaning-jobs/utils/createJobForm'` and replace with `import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'`. (If the file still has other imports from `createJobForm`, leave them.)

Gate:

```bash
pnpm lint && pnpm typecheck && pnpm exec vitest run src/shared/cleaner src/features/cleaning-jobs
```

Expect: no errors; all pass. This step is a commit of its own (refactor).

### Step 2: Add the row type

Edit `src/types/db.ts`. Find the line `export type ClientRow = Client & { companies: { name: string; color_motif: string } | null }` and replace with:

```ts
export type ClientRow = Client & { companies: { name: string; color_motif: string } | null }
// A client in the clients list: its preferred cleaners, each link with the cleaner embedded.
export type ClientListRow = ClientRow & {
  preferred_cleaners: { cleaner_id: string; cleaners: Cleaner | null }[]
}
```

(`Cleaner` is declared further down the file; a type alias may refer to it before its declaration.)

### Step 3: Create `src/features/clients/components/PreferredCleanerTags.tsx` (new file, in full)

```tsx
import { Space, Tag, Tooltip } from 'antd'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'
import { compareCleaners } from '@/shared/cleaner/cleanerOrder'
import type { Cleaner } from '@/types/db'

/** The most cleaners shown as their own tag; the rest collapse into a "+N" tag. */
export const MAX_SHOWN = 3

interface Props {
  cleaners: Cleaner[]
}

/**
 * A client's preferred cleaners as tags, in name order. Nobody shows a dash. More than MAX_SHOWN
 * shows the first MAX_SHOWN and a "+N" tag whose tooltip names the others.
 */
export function PreferredCleanerTags({ cleaners }: Props) {
  if (cleaners.length === 0) return <>-</>
  const sorted = [...cleaners].sort(compareCleaners)
  const shown = sorted.slice(0, MAX_SHOWN)
  const rest = sorted.slice(MAX_SHOWN)
  return (
    <Space size={[4, 4]} wrap>
      {shown.map((cleaner) => (
        <Tag key={cleaner.id} style={{ marginInlineEnd: 0 }}>
          {cleanerLabel(cleaner)}
        </Tag>
      ))}
      {rest.length > 0 ? (
        <Tooltip title={rest.map(cleanerLabel).join(', ')}>
          <Tag style={{ marginInlineEnd: 0 }}>{`+${String(rest.length)}`}</Tag>
        </Tooltip>
      ) : null}
    </Space>
  )
}
```

### Step 4: Create `src/features/clients/components/PreferredCleanerTags.test.tsx` (new file, in full)

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import type { Cleaner } from '@/types/db'

function cleaner(id: string, first: string, last: string, middle: string | null = null): Cleaner {
  return { id, first_name: first, middle_name: middle, last_name: last }
}

describe('PreferredCleanerTags', () => {
  it('shows a dash when there are no preferred cleaners', () => {
    render(<PreferredCleanerTags cleaners={[]} />)
    expect(screen.getByText('-')).toBeInTheDocument()
  })

  it('shows each cleaner by full name in name order', () => {
    render(
      <PreferredCleanerTags
        cleaners={[cleaner('k2', 'Zed', 'Adams'), cleaner('k1', 'Amy', 'Brown', 'Lee')]}
      />,
    )
    expect(screen.getAllByText(/Adams|Brown/).map((tag) => tag.textContent)).toEqual([
      'Amy Lee Brown',
      'Zed Adams',
    ])
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument()
  })

  it('shows exactly three names and no +N tag', () => {
    render(
      <PreferredCleanerTags
        cleaners={[
          cleaner('k1', 'Amy', 'Brown'),
          cleaner('k2', 'Ben', 'Clark'),
          cleaner('k3', 'Cal', 'Dunn'),
        ]}
      />,
    )
    expect(screen.getByText('Cal Dunn')).toBeInTheDocument()
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument()
  })

  it('collapses the rest into a +N tag whose tooltip lists them', async () => {
    render(
      <PreferredCleanerTags
        cleaners={[
          cleaner('k1', 'Amy', 'Brown'),
          cleaner('k2', 'Ben', 'Clark'),
          cleaner('k3', 'Cal', 'Dunn'),
          cleaner('k4', 'Dee', 'Evans'),
          cleaner('k5', 'Eli', 'Ford'),
        ]}
      />,
    )
    expect(screen.getByText('Cal Dunn')).toBeInTheDocument()
    expect(screen.queryByText('Dee Evans')).not.toBeInTheDocument()
    await userEvent.hover(screen.getByText('+2'))
    expect(await screen.findByText('Dee Evans, Eli Ford')).toBeInTheDocument()
  })
})
```

### Step 5: Edit `src/features/clients/pages/ClientList.tsx`

1. Find: `import type { ClientRow } from '@/types/db'`
   Replace: `import type { ClientListRow } from '@/types/db'`

2. Find: `import { CompanyTag } from '@/shared/company/CompanyTag'`
   Replace:
   ```
   import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
   import { CompanyTag } from '@/shared/company/CompanyTag'
   ```

3. Find: `  const { tableProps, searchFormProps, filters } = useTable<ClientRow, HttpError, SearchValues>({`
   Replace: `  const { tableProps, searchFormProps, filters } = useTable<ClientListRow, HttpError, SearchValues>({`

4. Find: `    meta: { select: '*, companies(name, color_motif)' },`
   Replace:
   ```
       meta: {
         select:
           '*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name))',
       },
   ```

5. Find: `        <Table.Column<ClientRow> dataIndex="name" title="Name" sorter />`
   Replace: `        <Table.Column<ClientListRow> dataIndex="name" title="Name" sorter />`

6. Find:
   ```
           <Table.Column<ClientRow>
             title="Company"
             render={(_, record) => <CompanyTag company={record.companies} />}
           />
           <Table.Column<ClientRow>
             title="Actions"
   ```
   Replace:
   ```
           <Table.Column<ClientListRow>
             title="Company"
             render={(_, record) => <CompanyTag company={record.companies} />}
           />
           <Table.Column<ClientListRow>
             title="Preferred cleaners"
             render={(_, record) => (
               <PreferredCleanerTags
                 cleaners={record.preferred_cleaners.flatMap((link) =>
                   link.cleaners ? [link.cleaners] : [],
                 )}
               />
             )}
           />
           <Table.Column<ClientListRow>
             title="Actions"
   ```

### Step 6: Edit `src/features/clients/pages/ClientList.test.tsx`

1. Find: `import type { ClientRow } from '@/types/db'`
   Replace: `import type { ClientListRow } from '@/types/db'`

2. Find the `rows` array declaration and both rows, from `const rows: ClientRow[] = [` through its closing `]`, and replace with:

```tsx
const rows: ClientListRow[] = [
  {
    id: 'c1',
    name: 'Xavier Ashby',
    company_id: 'co1',
    companies: { name: 'The Tidy Team', color_motif: 'red' },
    preferred_cleaners: [
      {
        cleaner_id: 'k2',
        cleaners: { id: 'k2', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
      },
      {
        cleaner_id: 'k1',
        cleaners: { id: 'k1', first_name: 'Amy', middle_name: 'Lee', last_name: 'Brown' },
      },
      { cleaner_id: 'k9', cleaners: null },
    ],
  },
  {
    id: 'c2',
    name: 'Yara Bexley',
    company_id: 'co2',
    companies: { name: 'Total Home Care', color_motif: 'cyan' },
    preferred_cleaners: [],
  },
]
```

3. Find:
   ```
       expect(useTable).toHaveBeenCalledWith(
         expect.objectContaining({ meta: { select: '*, companies(name, color_motif)' } }),
       )
   ```
   Replace:
   ```
       expect(useTable).toHaveBeenCalledWith(
         expect.objectContaining({
           meta: {
             select:
               '*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name))',
           },
         }),
       )
   ```

4. Find the test title `it('asks for the company name and colour with each client', () => {` and replace with `it('asks for the company and the preferred cleaners with each client', () => {`.

5. Before the line `  it('shows a search box and searches the client name', () => {` insert:

```tsx
  it('shows each client preferred cleaners in name order, and a dash when there are none', () => {
    useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
    render(<ClientList />)
    expect(screen.getByRole('columnheader', { name: 'Preferred cleaners' })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(first).getAllByText(/Adams|Brown/).map((tag) => tag.textContent)).toEqual([
      'Amy Lee Brown',
      'Zed Adams',
    ])
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(second).getByText('-')).toBeInTheDocument()
  })

```

### Step 7: Gates

```bash
pnpm lint && pnpm typecheck && pnpm test
```

Expect: no errors; every vitest file passes.

```bash
pnpm exec prettier --check src/types/db.ts src/shared/cleaner/cleanerLabel.ts src/shared/cleaner/cleanerLabel.test.ts src/features/clients/components/PreferredCleanerTags.tsx src/features/clients/components/PreferredCleanerTags.test.tsx src/features/clients/pages/ClientList.tsx src/features/clients/pages/ClientList.test.tsx src/features/cleaning-jobs/utils/createJobForm.ts src/features/cleaning-jobs/utils/createJobForm.test.ts src/features/cleaning-jobs/components/CleanerAssignment.tsx
```

Expect: `All matched files use Prettier code style!`. If not, run `pnpm exec prettier --write` on those files only.

### Step 8: See it work (manual) and e2e

```bash
pnpm db:reset && pnpm dev
```

Open `/clients` as a User and as an Admin. Expect: a "Preferred cleaners" column; Harbour Build Pty Ltd shows Aimee Calloway, Jen Ashdown, Joy Lindqvist and a `+1` tag (tooltip "Lynn Orchard"); Parker Bexley shows two tags; Sam Newbie shows `-`. Sorting by Name, searching and paging still work and the URL keeps them.

```bash
pnpm test:e2e
```

Expect: the existing suite passes with no change. If an e2e spec asserts the clients column headers, **stop and report** which one.

## Rollback

`git switch main && git branch -D feat/T3C-F54-Clients-List-Preferred-Cleaners`. No database change, so nothing else to undo.

## Conventional commits

Branch: `feat/T3C-F54-Clients-List-Preferred-Cleaners`. PR title: `feat(web): show preferred cleaners in the clients list`.

1. `refactor(web): move cleanerLabel to shared`
   - Stage: `src/shared/cleaner/cleanerLabel.ts`, `src/shared/cleaner/cleanerLabel.test.ts`, `src/features/cleaning-jobs/utils/createJobForm.ts`, `src/features/cleaning-jobs/utils/createJobForm.test.ts`, `src/features/cleaning-jobs/components/CleanerAssignment.tsx`.
   - Body: the clients feature needs it and a feature may not import another feature.
   - Footer: `Refs: T3C-F54`
2. `feat(web): add a preferred cleaners column to the clients list`
   - Stage: `src/types/db.ts`, `src/features/clients/components/PreferredCleanerTags.tsx`, `src/features/clients/pages/ClientList.tsx`.
   - Footer: `Refs: T3C-F54`
3. `test(web): cover the clients list preferred cleaners column`
   - Stage: `src/features/clients/components/PreferredCleanerTags.test.tsx`, `src/features/clients/pages/ClientList.test.tsx`.
   - Footer: `Refs: T3C-F54`
4. `docs(plans): add the clients list preferred cleaners plan`
   - Stage: `.claude/plans/T3C-F54-Clients-List-Preferred-Cleaners.md`.
   - Footer: `Refs: T3C-F54`

Each footer is followed by the `Co-Authored-By` line. If commit 2 alone fails `pnpm test` (the old `ClientList.test.tsx` asserts the old select string), squash commits 2 and 3 (a small pair may be squashed).
