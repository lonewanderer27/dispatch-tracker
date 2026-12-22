# T3C-F53 Show preferred cleaners on Create Cleaning Job

> **Status: PENDING REVIEW.** Not approved for implementation until the owner removes this line.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Later changes (2026-12-03)

- The owner replaced the "Preferred" tag with a blue star (`PreferredMark`, in `src/features/cleaning-jobs/components/PreferredMark.tsx`) after the picker's name. The picker's hint reads "Cleaners who work for {company}. ⭐ marks the preferred cleaners of the client". Where the Decisions below say "tag", read "star"; the search and ordering rules are unchanged.

## Why

- T3C-F53: "As a dispatcher, I want to see a client's preferred cleaners when I create a job for that client, so that I can pick the people they like first."
- Depends on T3C-B17 (table) and T3C-B33 (seed data to see it working).

## Facts (verified 2026-12-03)

1. T3C-B17 must be merged: `0048_preferred_cleaners.sql` exists and `src/types/database.types.ts` has `preferred_cleaners`. If not, **stop and report**.
2. The cleaner picker is `src/features/cleaning-jobs/components/CleanerAssignment.tsx`: an antd `Transfer` (Available | Assigned). Props today: `value?: string[]`, `onChange?`, `companyId?: string`.
3. It loads the chosen company's cleaners with refine `useList` on resource `company_cleaners` (filter `company_id eq companyId`, `meta.select: 'cleaner_id, cleaners(id, first_name, middle_name, last_name)'`, `pagination: { mode: 'off' }`, `queryOptions: { enabled: Boolean(companyId) }`). It sorts with `compareCleaners` from `@/shared/cleaner/cleanerOrder` and labels with `cleanerLabel` from `@/features/cleaning-jobs/utils/createJobForm`.
4. It builds `dataSource` as `cleaners.map((cleaner) => ({ key: cleaner.id, title: cleanerLabel(cleaner) }))` and renders with `render={(item) => item.title}` and `filterOption={(input, item) => item.title.toLowerCase().includes(input.trim().toLowerCase())}`.
5. `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx` already holds `const companyId = Form.useWatch('company_id', form)` and renders `<CleanerAssignment companyId={companyId} />` inside `<Form.Item label="Assign cleaners" name="cleaner_ids" ...>`. The client id is form field `client_id` (existing mode) and is `undefined` in new-client mode (`new_client` is used instead). `dependentFieldsToClear` already clears `cleaner_ids` when the company changes.
6. `CleanerAssignment.test.tsx` mocks `@refinedev/core` with one `useList` mock that returns the company cleaners for every call (lines 9 to 11 and the `beforeEach`). Adding a second `useList` call inside the component would feed it the wrong shape, so the preferred query lives in its own hook that the test mocks.
7. Hooks live one per file in `src/features/cleaning-jobs/hooks/` with a `.test.tsx` beside them (for example `useCleanersForCleaningJob.ts`).
8. Existing queries read through refine `useList` for table data (as `CleanerAssignment` does); `src/shared/supabase.ts` exports the typed client for RPC-style api functions. This plan uses `useList`, like the component it feeds.
9. The access control provider only hides write UI; this plan is read-only.

## Decisions already made (do not reopen)

- **Display = order and mark.** In the Transfer, the client's preferred cleaners who work for the chosen company come first in the Available list (still in `compareCleaners` order among themselves), then everyone else in `compareCleaners` order. Each preferred cleaner shows a small blue "Preferred" tag after the name. Nothing is auto-assigned.
- A preferred cleaner who does not work for the chosen company is not shown (the Transfer lists only company cleaners and the database refuses to assign anyone else).
- No client chosen, new-client mode, a client with no preferences, or a failed preferred query: the picker looks and behaves exactly as today.
- Search by name keeps working and matches the name only, not the word "Preferred".
- A cleaner moved to Assigned stays in the Assigned list in the order antd keeps; the "Preferred" tag still shows there.
- The hook is `usePreferredCleanerIds(clientId)` returning `Set<string>` of cleaner ids. It uses refine `useList` on `preferred_cleaners`, `meta.select: 'cleaner_id'`, filter `client_id eq clientId`, `pagination: { mode: 'off' }`, enabled only with a client id.
- `CleanerAssignment` gets a new optional prop `clientId?: string`. `CleaningJobCreate` passes `clientId={clientId}` from `Form.useWatch('client_id', form)`.
- No new e2e test (the lean suite stays at its target; this is unit-testable).

## Out of scope

- Adding or removing preferred cleaners, the clients list column (T3C-F54), any database change.
- Auto-assigning preferred cleaners.

## Steps

### Step 0: Preconditions

```bash
git status --short && git branch --show-current && grep -c "preferred_cleaners" src/types/database.types.ts && pnpm exec vitest run src/features/cleaning-jobs/components/CleanerAssignment.test.tsx
```

Expect: only `deno.lock` modified; a number of 3 or more; the CleanerAssignment test file passes. Otherwise **stop and report**. Then `git switch -c feat/T3C-F53-Create-Job-Preferred-Cleaners`.

### Step 1: Create `src/features/cleaning-jobs/hooks/usePreferredCleanerIds.ts` (new file, in full)

```ts
import { useList } from '@refinedev/core'

/** A preferred_cleaners row, reduced to the cleaner. */
interface PreferredLink {
  cleaner_id: string
}

/**
 * The ids of a client's preferred cleaners (preferred_cleaners rows). Loads nothing until a client
 * is chosen. While loading, or when the query fails, the set is empty, so the caller shows the
 * normal list.
 */
export function usePreferredCleanerIds(clientId: string | undefined): Set<string> {
  const { result } = useList<PreferredLink>({
    resource: 'preferred_cleaners',
    pagination: { mode: 'off' },
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    meta: { select: 'cleaner_id' },
    queryOptions: { enabled: Boolean(clientId) },
  })
  if (!clientId) return new Set()
  return new Set(result.data.map((link) => link.cleaner_id))
}
```

### Step 2: Create `src/features/cleaning-jobs/hooks/usePreferredCleanerIds.test.tsx` (new file, in full)

```tsx
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePreferredCleanerIds } from '@/features/cleaning-jobs/hooks/usePreferredCleanerIds'

const useList = vi.fn()

vi.mock('@refinedev/core', () => ({ useList: (args: unknown) => useList(args) as unknown }))

beforeEach(() => {
  useList.mockReset()
  useList.mockReturnValue({ result: { data: [{ cleaner_id: 'k1' }, { cleaner_id: 'k2' }] } })
})

describe('usePreferredCleanerIds', () => {
  it("asks for the chosen client's preferred cleaners", () => {
    renderHook(() => usePreferredCleanerIds('cl1'))
    expect(useList).toHaveBeenCalledWith({
      resource: 'preferred_cleaners',
      pagination: { mode: 'off' },
      filters: [{ field: 'client_id', operator: 'eq', value: 'cl1' }],
      meta: { select: 'cleaner_id' },
      queryOptions: { enabled: true },
    })
  })

  it('returns the cleaner ids as a set', () => {
    const { result } = renderHook(() => usePreferredCleanerIds('cl1'))
    expect([...result.current]).toEqual(['k1', 'k2'])
  })

  it('loads nothing and returns an empty set when no client is chosen', () => {
    const { result } = renderHook(() => usePreferredCleanerIds(undefined))
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({ filters: [], queryOptions: { enabled: false } }),
    )
    expect(result.current.size).toBe(0)
  })
})
```

### Step 3: Edit `src/features/cleaning-jobs/components/CleanerAssignment.tsx`

Make these exact edits, in order.

1. Find: `import { Grid, Transfer } from 'antd'`
   Replace: `import { Grid, Tag, Transfer } from 'antd'`

2. Find: `import { cleanerLabel } from '@/features/cleaning-jobs/utils/createJobForm'`
   Replace:

   ```ts
   import { usePreferredCleanerIds } from '@/features/cleaning-jobs/hooks/usePreferredCleanerIds'
   import { cleanerLabel } from '@/features/cleaning-jobs/utils/createJobForm'
   ```

3. Find:

   ```
     /** The chosen company. Only cleaners who work for it are listed; with none, nobody is. */
     companyId?: string
   }
   ```

   Replace:

   ```
     /** The chosen company. Only cleaners who work for it are listed; with none, nobody is. */
     companyId?: string
     /** The chosen client. Their preferred cleaners who work for the company are listed first and tagged. */
     clientId?: string
   }
   ```

4. Find: `export function CleanerAssignment({ value = [], onChange, companyId }: Props) {`
   Replace: `export function CleanerAssignment({ value = [], onChange, companyId, clientId }: Props) {`

5. Find:

   ```
     const cleaners = companyId
       ? result.data.flatMap((link) => (link.cleaners ? [link.cleaners] : [])).sort(compareCleaners)
       : []
     const dataSource = cleaners.map((cleaner) => ({
       key: cleaner.id,
       title: cleanerLabel(cleaner),
     }))
   ```

   Replace:

   ```
     const cleaners = companyId
       ? result.data.flatMap((link) => (link.cleaners ? [link.cleaners] : [])).sort(compareCleaners)
       : []
     // The client's preferred cleaners come first; each group keeps the usual name order.
     const preferredIds = usePreferredCleanerIds(clientId)
     const ordered = [
       ...cleaners.filter((cleaner) => preferredIds.has(cleaner.id)),
       ...cleaners.filter((cleaner) => !preferredIds.has(cleaner.id)),
     ]
     const dataSource = ordered.map((cleaner) => ({
       key: cleaner.id,
       title: cleanerLabel(cleaner),
       preferred: preferredIds.has(cleaner.id),
     }))
   ```

6. Find: `      render={(item) => item.title}`
   Replace:
   ```
         render={(item) => (
           <>
             {item.title}
             {item.preferred ? (
               <Tag color="blue" style={{ marginInlineStart: 8, marginInlineEnd: 0 }}>
                 Preferred
               </Tag>
             ) : null}
           </>
         )}
   ```

### Step 4: Pass the client from the page

Edit `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`.

1. Find: `  const companyId = Form.useWatch('company_id', form)`
   Replace:

   ```
     const companyId = Form.useWatch('company_id', form)
     const clientId = Form.useWatch('client_id', form)
   ```

2. Find: `                  <CleanerAssignment companyId={companyId} />`
   Replace: `                  <CleanerAssignment companyId={companyId} clientId={clientId} />`

3. Find:
   ```
                       ? `Shows the cleaners who work for ${companyName}.`
   ```
   Replace:
   ```
                       ? `Shows the cleaners who work for ${companyName}. The client's preferred cleaners come first.`
   ```

### Step 5: Update `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx`

1. Find: `const useList = vi.fn()`
   Replace:

   ```
   const useList = vi.fn()
   const usePreferredCleanerIds = vi.fn<(clientId?: string) => Set<string>>()

   vi.mock('@/features/cleaning-jobs/hooks/usePreferredCleanerIds', () => ({
     usePreferredCleanerIds: (clientId?: string) => usePreferredCleanerIds(clientId),
   }))
   ```

2. Find: `beforeEach(() => {\n  useList.mockReturnValue({` (the first lines of the `beforeEach`) and insert as its first statement:

   ```
     usePreferredCleanerIds.mockReset()
     usePreferredCleanerIds.mockReturnValue(new Set())
   ```

3. At the end of the `describe('CleanerAssignment', ...)` block, before its closing `})` (the last line of the file), add:

```tsx
it('lists the client preferred cleaners first, tagged Preferred', () => {
  // Zed Adams is preferred, so he comes before Amy Lee Brown even though Amy sorts first.
  usePreferredCleanerIds.mockReturnValue(new Set(['k1']))
  render(<CleanerAssignment companyId="co1" clientId="cl1" />)
  expect(usePreferredCleanerIds).toHaveBeenCalledWith('cl1')
  expect(screen.getAllByText(/Adams|Brown/).map((item) => item.textContent)).toEqual([
    'Zed AdamsPreferred',
    'Amy Lee Brown',
  ])
  expect(screen.getAllByText('Preferred')).toHaveLength(1)
})

it('looks the same as before when the client has no preferred cleaners', () => {
  render(<CleanerAssignment companyId="co1" clientId="cl1" />)
  expect(screen.queryByText('Preferred')).not.toBeInTheDocument()
  expect(screen.getAllByText(/Adams|Brown/).map((item) => item.textContent)).toEqual([
    'Amy Lee Brown',
    'Zed Adams',
  ])
})

it('ignores a preferred cleaner who does not work for the company', () => {
  usePreferredCleanerIds.mockReturnValue(new Set(['not-in-company']))
  render(<CleanerAssignment companyId="co1" clientId="cl1" />)
  expect(screen.queryByText('Preferred')).not.toBeInTheDocument()
  expect(screen.queryByText('not-in-company')).not.toBeInTheDocument()
})

it('searches by name only, not by the Preferred tag', async () => {
  usePreferredCleanerIds.mockReturnValue(new Set(['k1']))
  render(<CleanerAssignment companyId="co1" clientId="cl1" />)
  const [availableSearch] = screen.getAllByPlaceholderText('Search cleaners')
  if (!availableSearch) throw new Error('Available search box not found')
  await userEvent.type(availableSearch, 'prefer')
  expect(screen.queryByText('Amy Lee Brown')).not.toBeInTheDocument()
  expect(screen.queryByText('Zed Adams')).not.toBeInTheDocument()
})
```

If the textContent of a preferred row does not equal `'Zed AdamsPreferred'` (antd may add a separator), **stop and report** the actual text; do not guess.

### Step 6: Check the page test

```bash
pnpm exec vitest run src/features/cleaning-jobs
```

Expect: all files pass. If a `CleaningJobCreate*.test.tsx` file fails because `useList` is called for `preferred_cleaners` and its mock returns the wrong shape, **stop and report** the failing file and the mock; the fix is to mock `usePreferredCleanerIds` there the same way as in Step 5, but the owner decides.

### Step 7: Gates

```bash
pnpm lint && pnpm typecheck && pnpm test
```

Expect: no errors; every vitest file passes.

```bash
pnpm exec prettier --check src/features/cleaning-jobs/hooks/usePreferredCleanerIds.ts src/features/cleaning-jobs/hooks/usePreferredCleanerIds.test.tsx src/features/cleaning-jobs/components/CleanerAssignment.tsx src/features/cleaning-jobs/components/CleanerAssignment.test.tsx src/features/cleaning-jobs/pages/CleaningJobCreate.tsx
```

Expect: `All matched files use Prettier code style!`. If not, run `pnpm exec prettier --write` on those five files only.

### Step 8: See it work (manual)

```bash
pnpm db:reset && pnpm dev
```

Sign in as an Admin, open Create cleaning job, pick company The Tidy Team and client Harbour Build Pty Ltd. Expect: Aimee Calloway, Jen Ashdown, Joy Lindqvist and Lynn Orchard are first in Available, each with a blue "Preferred" tag, then the other six. Change the client to Sam Newbie: no tags, normal order.

```bash
pnpm test:e2e
```

Expect: the existing suite passes with no change.

## Rollback

`git switch main && git branch -D feat/T3C-F53-Create-Job-Preferred-Cleaners`. No database change, so nothing else to undo.

## Conventional commits

Branch: `feat/T3C-F53-Create-Job-Preferred-Cleaners`. PR title: `feat(web): show preferred cleaners on create cleaning job`.

1. `feat(web): list a client's preferred cleaners first when creating a job`
   - Stage: `src/features/cleaning-jobs/hooks/usePreferredCleanerIds.ts`, `src/features/cleaning-jobs/components/CleanerAssignment.tsx`, `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`.
   - Footer: `Refs: T3C-F53`
2. `test(web): cover the preferred cleaners picker`
   - Stage: `src/features/cleaning-jobs/hooks/usePreferredCleanerIds.test.tsx`, `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx`.
   - Footer: `Refs: T3C-F53`
3. `docs(plans): add the create job preferred cleaners plan`
   - Stage: `.claude/plans/T3C-F53-Create-Job-Preferred-Cleaners.md`.
   - Footer: `Refs: T3C-F53`

Each footer is followed by the `Co-Authored-By` line.

Note for commit 1: the project rule is that every commit leaves the suites green. The new prop is optional and the `CleanerAssignment.test.tsx` edit in Step 5 is needed for the component to pass its own test, so if commit 1 alone fails `pnpm test`, squash commits 1 and 2 into one `feat(web)` commit (a small pair may be squashed).
