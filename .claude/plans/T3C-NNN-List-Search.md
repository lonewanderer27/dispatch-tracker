# T3C-NNN Search on the Clients, Contacts, Cleaners, Areas and Items lists

> **Status: Implemented on `feat/T3C-NNN-List-Search`.**
>
> The search shipped without the Search button (Enter submits, and emptying the box submits on its own), and the separate Company Cleaners screen was merged into Cleaners before the branch landed, so its search is part of the Cleaners list. The steps below are updated to match the code.
>
> The plan's open question is closed: a reload keeps the search box filled, because `SearchBar` reads the words back out of the table's `filters`. Every filter also carries a `key`, which Refine needs to keep more than one top-level `or` filter.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Stage explicit paths only.

## Why

Source: owner request in conversation (2026-11-28). No ticket yet, so the number is `NNN`. The five list pages show every row with no way to find one, and pagination hides most of them. Acceptance:

- Each of the five lists has a search box above the table: Clients, Contacts, Cleaners, Areas, Items.
- Typing text and pressing Enter keeps only rows that match. Clearing the box and searching again shows every row.
- The search is part of the URL, so a reload, a bookmark or a shared link keeps the box filled and the rows filtered.
- The match is case-insensitive and "contains". The text is split into words; a row must match **every** word, and a word may match any of the fields listed below. So `ann lee` finds first name Ann, last name Lee.
- Searching goes back to page 1 and works with the existing sort.
- The filtering runs in the database (PostgREST), so it covers rows on other pages, not only the loaded page.

| List     | Resource   | Searched fields                          |
| -------- | ---------- | ---------------------------------------- |
| Clients  | `clients`  | `name`                                   |
| Contacts | `contacts` | `first_name`, `last_name`, `contact_no`  |
| Cleaners | `cleaners` | `first_name`, `middle_name`, `last_name` |
| Areas    | `areas`    | `name`, `description`                    |
| Items    | `items`    | `name`, `description`                    |

## Facts (verified 2026-11-28, re-checked 2026-11-30 after the rebase onto `main`)

Branch at the time of writing: `main`. Untracked files are only `.claude/plans/T3C-NNN-*.md`.

1. **Lists.** Each page is `src/features/<feature>/pages/<Name>List.tsx` and calls `useTable` from `@refinedev/antd`: `ClientList.tsx` (`useTable<ClientRow, HttpError, SearchValues>`, meta select `'*, companies(name, color_motif)'`), `ContactList.tsx` (`useTable<ContactRow>`, select `'*, clients(name)'`), `CleanerList.tsx` (`useTable<CleanerWithCompanies>`, `resource: 'cleaners'`, `pagination: { mode: 'off' }`, meta select `'*, company_cleaners(id, company_id, companies(name, color_motif))'`, company filter applied **in the browser** by `matchesCompanyFilter`), `AreaList.tsx` and `ItemList.tsx` (`useTable<Area>` / `useTable<Item>`, `<List headerButtons={() => <CreateButton />}>`). None has search today.
2. **Columns.** `clients(name)`; `contacts(first_name, last_name, contact_no)`, all `text not null` (`0008_contacts.sql`); `cleaners(first_name, middle_name null, last_name)`; `areas` and `items` `(name, description null)` (`src/types/database.types.ts`). All are `text`, so `ilike` works. No database change is needed, and at this size no index either.
3. **Data provider.** `src/app/providers/dataProvider.ts` is `@refinedev/supabase`. Its `contains` filter becomes `ilike '%value%'`. Its `or` filter (`node_modules/@refinedev/supabase/dist/index.mjs:92-115`) builds `field.ilike."%value%",field.ilike."%value%"` for `query.or(...)`, quoting the value. **A `"` or `\` inside the value would break that quoting**, so the helper below strips them. Several top-level `or` filters are ANDed. The provider throws on `and`, so do not use it.
4. **Refine search form.** `useTable` from `@refinedev/antd` takes `onSearch(values)` returning `CrudFilters` and returns `searchFormProps` (`{ form, onFinish }`) and `filters`. `onFinish` resets to page 1 and calls `setFilters` (`node_modules/@refinedev/antd/dist/index.mjs:1246-1252`). Refine does not put the form values back after a reload; with `syncWithLocation: true` the filters stay in the URL and the table stays filtered, so `SearchBar` reads the words back out of `filters` and fills the box itself.
5. **Existing tests mock `useTable`** and return only `{ tableProps }` (`ClientList.test.tsx`, `CleanerList.test.tsx`). `searchFormProps` is then `undefined`; spreading `undefined` into `<Form>` is valid and `SearchBar` reads `formProps?.form`, so those tests keep passing without edits. Confirm in Step 3. The search cases added in Step 4 add `searchFormProps: {}` to the mock.
6. **Layout rules** (`AGENTS.md`, [0008](../../docs/architecture/0008-Feature-Folders.md)): code used by two or more features goes in `src/shared/`; features never import each other; import with `@/`. `src/shared/ui/Card.tsx` already holds shared Ant Design UI. The new helper and component are used by five features, so they go in `src/shared/search/`.
7. **Tests** sit next to the file they test. Lists with a test file today: `ClientList`, `CleanerList`. `ContactList`, `AreaList`, `ItemList` have none.
8. `e2e/color-motifs.spec.ts` opens `/clients` and `/cleaners` to check the company pills, but it does not touch a search box, and `T3C-NNN-Lean-E2E-Suite.md` aims to keep Playwright small, so this plan adds **no** e2e test.
9. **Filter keys.** Refine compares top-level filters with `compareFilters` (`node_modules/@refinedev/core/dist/index.mjs:169-176`): for `or`/`and` it matches on `key` and operator only. Two keyless `or` filters compare equal, so `setFilters` merges them and **only the first word is kept**; the console warns that multiple conditional filters need a `key`. `searchFilters` therefore gives each word `key: 'search-<index>'`. Confirmed in the browser before the fix: `harbour build` sent one `or` filter and the box fell back to `harbour`.
10. **Filters in the URL.** `stringifyTableParams` and `parseTableParams` (`node_modules/@refinedev/core/dist/index.mjs:129-160`) use `qs` at depth 10 with `arrayFormat: 'indices'`, so an `or` filter with an array of `{ field, operator, value }` round-trips through the query, `key` included.

## Decisions already made (do not reopen)

- **Server-side search** through Refine `onSearch` and `searchFormProps`. Not a browser-side filter of the loaded page, and not a database function.
- **One shared helper** `searchFilters(text, fields)` and **one shared component** `SearchBar`, used by all five lists. No per-list copy.
- **Word-by-word AND of ORs**, as in Why. One `or` filter per word.
- **Submit-based**, not search-as-you-type: one `Input` in a Refine-driven `Form`. Enter submits, which avoids a request per keystroke. There is no Search button; emptying the box submits on its own so every row returns without a key press.
- **Own columns only.** No search through relations (a contact by its client's name, a client by its company's name). It would need `!inner` embeds and is more than the ask.
- **Cleaners keeps its company filter.** The `cleaners` list searches the resource it already lists, and its browser-side company filter still applies on top of the search result.
- **The URL is the record of the search.** `syncWithLocation: true` already puts the filters in the query, so a reload must fill the box from them rather than add a second source of truth. `SearchBar` takes the table's `filters` and writes `searchText(filters)` into the form when they change. No extra `q` query parameter, so nothing to keep in step by hand.
- **Every word filter gets a key.** Refine merges keyless top-level `or` filters (Fact 9), so without keys a two-word search silently searches the first word only.
- No migration, no new dependency, no new index.

## Out of scope

Searching other lists (Cleaning Jobs has its own filters, Companies, Users, Cleaning Types and Statuses are untouched). Search through related records. Highlighting matches. Fuzzy or ranked matching. Full-text indexes. Playwright tests.

## Steps

### Step 0. Start clean

```bash
git branch --show-current && git status --short
```

**Expect:** a feature branch (create `feat/T3C-NNN-List-Search` from `main` first if it prints `main`), and `git status --short` lists only untracked `.claude/plans/` files.

### Step 1. Plan commit

Commit this plan alone (Conventional commits, commit 1).

### Step 2. Add the helper and the component

Create `src/shared/search/searchFilters.ts` with exactly:

```ts
import type { CrudFilter, CrudFilters } from '@refinedev/core'

// What the search form submits. `q` is empty or missing when the box is blank.
export interface SearchValues {
  q?: string
}

// Turns what the user typed into Refine filters. The text is split into words. A row must match
// every word (one `or` filter each), and a word may match any of `fields`. A blank text returns no
// filters, which shows every row. `"` and `\` are removed because the Supabase data provider
// quotes values inside an `or` filter and they would break that quoting.
export function searchFilters(text: string | undefined, fields: string[]): CrudFilters {
  const words = (text ?? '')
    .replace(/["\\]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0)
  return words.map((word): CrudFilter => ({
    operator: 'or',
    value: fields.map((field) => ({ field, operator: 'contains', value: word })),
  }))
}
```

Create `src/shared/search/SearchBar.tsx` with exactly:

```tsx
import { Form, Input } from 'antd'
import type { FormProps } from 'antd'
import type { SearchValues } from '@/shared/search/searchFilters'

// The search box above a list table. Pass `searchFormProps` from Refine's `useTable`; its
// `onSearch` option decides how the text becomes filters.
export function SearchBar({
  formProps,
  placeholder,
}: {
  formProps: FormProps
  placeholder: string
}) {
  return (
    <Form
      {...formProps}
      layout="inline"
      style={{ marginBottom: 16 }}
      // Emptying the box (the clear button or backspace) shows every row again without Enter.
      onValuesChange={(changed: SearchValues, all: SearchValues) => {
        if (changed.q === '') formProps.form?.submit()
        formProps.onValuesChange?.(changed, all)
      }}
    >
      <Form.Item name="q">
        <Input
          allowClear
          aria-label={placeholder}
          placeholder={placeholder}
          style={{ width: 320 }}
        />
      </Form.Item>
    </Form>
  )
}
```

**Gate:**

```bash
pnpm exec prettier --write src/shared/search/searchFilters.ts src/shared/search/SearchBar.tsx && pnpm exec eslint src/shared/search && pnpm exec tsc --noEmit -p tsconfig.app.json
```

**Expect:** Prettier lists both files, ESLint and `tsc` print nothing.

Commit 2.

### Step 3. Wire the five lists

In every list, add the two imports after the last existing `import` line, change the `useTable` call, and put the `SearchBar` as the first child of `<List>`. Each pair below is an exact find (occurs once) and replace.

**3a. `src/features/clients/pages/ClientList.tsx`**

Find:

```tsx
import { CompanyTag } from '@/shared/company/CompanyTag'
```

Replace with:

```tsx
import { CompanyTag } from '@/shared/company/CompanyTag'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, type SearchValues } from '@/shared/search/searchFilters'
```

Find:

```tsx
  const { tableProps } = useTable<ClientRow, HttpError, SearchValues>({
    syncWithLocation: true,
```

Replace with:

```tsx
  const { tableProps, searchFormProps } = useTable<ClientRow, HttpError, SearchValues>({
    syncWithLocation: true,
    filters: { defaultBehavior: 'replace' },
    onSearch: (values: SearchValues) => searchFilters(values.q, ['name']),
```

Find:

```tsx
    <List>
      <Table {...tableProps} rowKey="id">
```

Replace with:

```tsx
    <List>
      <SearchBar formProps={searchFormProps} placeholder="Search clients" />
      <Table {...tableProps} rowKey="id">
```

**3b. `src/features/contacts/pages/ContactList.tsx`**

Find:

```tsx
import type { ContactRow } from '@/types/db'
```

Replace with:

```tsx
import type { ContactRow } from '@/types/db'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, type SearchValues } from '@/shared/search/searchFilters'
```

Find:

```tsx
  const { tableProps } = useTable<ContactRow>({
    syncWithLocation: true,
```

Replace with:

```tsx
  const { tableProps, searchFormProps } = useTable<ContactRow>({
    syncWithLocation: true,
    filters: { defaultBehavior: 'replace' },
    onSearch: (values: SearchValues) =>
      searchFilters(values.q, ['first_name', 'last_name', 'contact_no']),
```

Find:

```tsx
    <List>
      <Table {...tableProps} rowKey="id">
```

Replace with:

```tsx
    <List>
      <SearchBar formProps={searchFormProps} placeholder="Search contacts" />
      <Table {...tableProps} rowKey="id">
```

**3c. `src/features/cleaners/pages/CleanerList.tsx`**

This list owns the company filter as well, so the search box goes inside the existing `Space`, next to the filter.

Find:

```tsx
import { useState } from 'react'
import { useDelete, useList } from '@refinedev/core'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { App, Select, Space, Table, Typography } from 'antd'
import type { CleanerCompanyLink, CleanerWithCompanies, Company } from '@/types/db'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { matchesCompanyFilter, NO_COMPANY } from '@/features/cleaners/companyFilter'
```

Replace with:

```tsx
import { useState } from 'react'
import { useDelete, useList } from '@refinedev/core'
import type { HttpError } from '@refinedev/core'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { App, Select, Space, Table, Typography } from 'antd'
import type { CleanerCompanyLink, CleanerWithCompanies, Company } from '@/types/db'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, type SearchValues } from '@/shared/search/searchFilters'
import { matchesCompanyFilter, NO_COMPANY } from '@/features/cleaners/companyFilter'
```

Find:

```tsx
  const { tableProps } = useTable<CleanerWithCompanies>({
    resource: 'cleaners',
    pagination: { mode: 'off' },
```

Replace with:

```tsx
  const { tableProps, searchFormProps } = useTable<CleanerWithCompanies, HttpError, SearchValues>({
    resource: 'cleaners',
    syncWithLocation: true,
    pagination: { mode: 'off' },
    filters: { defaultBehavior: 'replace' },
    onSearch: (values: SearchValues) =>
      searchFilters(values.q, ['first_name', 'middle_name', 'last_name']),
```

Find:

```tsx
      <Space style={{ marginBottom: 16 }} wrap>
        <Select
```

Replace with:

```tsx
      <Space align="start" wrap>
        <SearchBar formProps={searchFormProps} placeholder="Search cleaners" />
        <Select
```

**3d. `src/features/areas/pages/AreaList.tsx`**

Find:

```tsx
import type { Area } from '@/types/db'
```

Replace with:

```tsx
import type { Area } from '@/types/db'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, type SearchValues } from '@/shared/search/searchFilters'
```

Find:

```tsx
  const { tableProps } = useTable<Area>({
    syncWithLocation: true,
```

Replace with:

```tsx
  const { tableProps, searchFormProps } = useTable<Area>({
    syncWithLocation: true,
    filters: { defaultBehavior: 'replace' },
    onSearch: (values: SearchValues) => searchFilters(values.q, ['name', 'description']),
```

Find:

```tsx
    <List headerButtons={() => <CreateButton />}>
      <Table
```

Replace with:

```tsx
    <List headerButtons={() => <CreateButton />}>
      <SearchBar formProps={searchFormProps} placeholder="Search areas" />
      <Table
```

**3e. `src/features/items/pages/ItemList.tsx`**: same as 3d with `Item`, `Search items`:

Find `import type { Item } from '@/types/db'`; replace with that line plus the two search imports (as in 3d).

Find:

```tsx
  const { tableProps } = useTable<Item>({
    syncWithLocation: true,
```

Replace with:

```tsx
  const { tableProps, searchFormProps } = useTable<Item>({
    syncWithLocation: true,
    filters: { defaultBehavior: 'replace' },
    onSearch: (values: SearchValues) => searchFilters(values.q, ['name', 'description']),
```

Find:

```tsx
    <List headerButtons={() => <CreateButton />}>
      <Table
```

Replace with:

```tsx
    <List headerButtons={() => <CreateButton />}>
      <SearchBar formProps={searchFormProps} placeholder="Search items" />
      <Table
```

**Gate:**

```bash
FILES="src/features/clients/pages/ClientList.tsx src/features/contacts/pages/ContactList.tsx src/features/cleaners/pages/CleanerList.tsx src/features/areas/pages/AreaList.tsx src/features/items/pages/ItemList.tsx"
pnpm exec prettier --write $FILES && pnpm exec eslint $FILES && pnpm exec tsc --noEmit -p tsconfig.app.json && pnpm exec vitest run src/features/clients src/features/cleaners
```

**Expect:** ESLint and `tsc` print nothing; Vitest passes every existing test in the two folders with no failures (this confirms Fact 5). If an existing test fails on `searchFormProps`, stop and report.

Commit 3.

### Step 4. Tests

Create `src/shared/search/searchFilters.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { searchFilters } from '@/shared/search/searchFilters'

describe('searchFilters', () => {
  it('returns no filters for blank text', () => {
    expect(searchFilters(undefined, ['name'])).toEqual([])
    expect(searchFilters('   ', ['name'])).toEqual([])
  })

  it('matches one word against every field', () => {
    expect(searchFilters('Kit', ['name', 'description'])).toEqual([
      {
        operator: 'or',
        value: [
          { field: 'name', operator: 'contains', value: 'Kit' },
          { field: 'description', operator: 'contains', value: 'Kit' },
        ],
      },
    ])
  })

  it('makes one filter per word so every word must match', () => {
    expect(searchFilters('  ann   lee ', ['first_name', 'last_name'])).toEqual([
      {
        operator: 'or',
        value: [
          { field: 'first_name', operator: 'contains', value: 'ann' },
          { field: 'last_name', operator: 'contains', value: 'ann' },
        ],
      },
      {
        operator: 'or',
        value: [
          { field: 'first_name', operator: 'contains', value: 'lee' },
          { field: 'last_name', operator: 'contains', value: 'lee' },
        ],
      },
    ])
  })

  it('drops quotes and backslashes that would break the or syntax', () => {
    expect(searchFilters('a"b\\c', ['name'])).toEqual([
      { operator: 'or', value: [{ field: 'name', operator: 'contains', value: 'a' }] },
      { operator: 'or', value: [{ field: 'name', operator: 'contains', value: 'b' }] },
      { operator: 'or', value: [{ field: 'name', operator: 'contains', value: 'c' }] },
    ])
  })
})
```

Create `src/shared/search/SearchBar.test.tsx` with exactly:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import { describe, expect, it, vi } from 'vitest'
import { SearchBar } from '@/shared/search/SearchBar'

function WithForm({ onFinish }: { onFinish: (values: { q?: string }) => void }) {
  const [form] = Form.useForm()
  return <SearchBar formProps={{ form, onFinish }} placeholder="Search areas" />
}

describe('SearchBar', () => {
  it('submits the typed text under the name q when Enter is pressed', async () => {
    const onFinish = vi.fn()
    render(<SearchBar formProps={{ onFinish }} placeholder="Search areas" />)
    await userEvent.type(screen.getByRole('textbox', { name: 'Search areas' }), 'kitchen{enter}')
    await waitFor(() => {
      expect(onFinish).toHaveBeenCalledWith({ q: 'kitchen' })
    })
  })

  it('submits again when the box is emptied, without pressing Enter', async () => {
    const onFinish = vi.fn()
    render(<WithForm onFinish={onFinish} />)
    const box = screen.getByRole('textbox', { name: 'Search areas' })
    await userEvent.type(box, 'kitchen')
    await userEvent.clear(box)
    await waitFor(() => {
      expect(onFinish).toHaveBeenLastCalledWith({ q: '' })
    })
  })
})
```

Create `src/features/areas/pages/AreaList.test.tsx` with exactly:

```tsx
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AreaList } from '@/features/areas/pages/AreaList'

const useTable = vi.fn()

vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  CreateButton: () => <button type="button">create</button>,
  EditButton: () => <button type="button">edit</button>,
  DeleteButton: () => <button type="button">delete</button>,
  useTable: (options: unknown) => useTable(options) as unknown,
}))

beforeEach(() => {
  useTable.mockReset()
  useTable.mockReturnValue({
    tableProps: { dataSource: [], pagination: false },
    searchFormProps: {},
  })
})

describe('AreaList', () => {
  it('shows a search box', () => {
    render(<AreaList />)
    expect(screen.getByRole('textbox', { name: 'Search areas' })).toBeInTheDocument()
  })

  it('searches the name and the description', () => {
    render(<AreaList />)
    const { onSearch } = useTable.mock.lastCall?.[0] as {
      onSearch: (values: { q?: string }) => unknown
    }
    expect(onSearch({ q: 'kit' })).toEqual([
      {
        operator: 'or',
        value: [
          { field: 'name', operator: 'contains', value: 'kit' },
          { field: 'description', operator: 'contains', value: 'kit' },
        ],
      },
    ])
    expect(onSearch({ q: '' })).toEqual([])
  })
})
```

Create `src/features/items/pages/ItemList.test.tsx`: the same file with `AreaList` → `ItemList`, the import path `@/features/areas/pages/AreaList` → `@/features/items/pages/ItemList`, `describe('AreaList'` → `describe('ItemList'`, and `Search areas` → `Search items`.

Edit `src/features/cleaners/pages/CleanerList.test.tsx`, which already covers the company pills. Add `searchFormProps: {}` to the `useTable` mock returned by `beforeEach`, then insert before the final `})`:

```tsx
it('shows a search box', () => {
  render(<CleanerList />)
  expect(screen.getByRole('textbox', { name: 'Search cleaners' })).toBeInTheDocument()
})

it('searches the first, middle and last name', () => {
  render(<CleanerList />)
  const { onSearch } = useTable.mock.lastCall?.[0] as {
    onSearch: (values: { q?: string }) => unknown
  }
  expect(onSearch({ q: 'kit' })).toEqual([
    {
      operator: 'or',
      value: [
        { field: 'first_name', operator: 'contains', value: 'kit' },
        { field: 'middle_name', operator: 'contains', value: 'kit' },
        { field: 'last_name', operator: 'contains', value: 'kit' },
      ],
    },
  ])
  expect(onSearch({ q: '' })).toEqual([])
})
```

Create `src/features/contacts/pages/ContactList.test.tsx`: same as the `AreaList.test.tsx` file with `ContactList` from `@/features/contacts/pages/ContactList`, box name `Search contacts`, title `searches the names and the phone number`, and fields `first_name`, `last_name`, `contact_no`.

Edit `src/features/clients/pages/ClientList.test.tsx`. Find the last two lines of the file:

```tsx
  })
})
```

(the final `})` closing `describe`, preceded by the closing of the last `it`). Insert before the final `})`:

```tsx
it('shows a search box and searches the client name', () => {
  useTable.mockReturnValue({
    tableProps: { dataSource: rows, pagination: false },
    searchFormProps: {},
  })
  render(<ClientList />)
  expect(screen.getByRole('textbox', { name: 'Search clients' })).toBeInTheDocument()
  const { onSearch } = useTable.mock.lastCall?.[0] as {
    onSearch: (values: { q?: string }) => unknown
  }
  expect(onSearch({ q: 'harbour' })).toEqual([
    { operator: 'or', value: [{ field: 'name', operator: 'contains', value: 'harbour' }] },
  ])
})
```

**Gate:**

```bash
pnpm exec prettier --write src/shared/search src/features/areas/pages/AreaList.test.tsx src/features/items/pages/ItemList.test.tsx src/features/cleaners/pages/CleanerList.test.tsx src/features/contacts/pages/ContactList.test.tsx src/features/clients/pages/ClientList.test.tsx && pnpm exec eslint src && pnpm exec tsc --noEmit -p tsconfig.app.json && pnpm exec vitest run src/shared/search src/features/areas src/features/items src/features/cleaners src/features/contacts src/features/clients
```

**Expect:** ESLint and `tsc` print nothing; Vitest ends with no failures. (`prettier --write` on `src/shared/search` touches only the files this plan created.)

Commit 4.

### Step 5. Docs

`README.md` lists the folders under `src/shared/`, so add `search/` there with the text "the list search box and filter helper (SearchBar, searchFilters)". No `docs/architecture/` file: this is not a major architectural change.

**Gate:** `pnpm exec prettier --check README.md`. **Expect:** "All matched files use Prettier code style!". Commit 5.

### Step 6. Full gate

```bash
pnpm test:all
```

**Expect:** exits 0. It needs Docker (`pnpm db:start`). If Docker is not available, stop and report; do not skip it silently.

### Step 7. Manual check (needs `pnpm dev` and a signed-in Admin or Super Admin; local seed data)

1. `/contacts`: search `priya`. **Expect** only Priya Shah. Search `tom reyes`. **Expect** only Tom Reyes. Search `9000`. **Expect** Priya Shah and Lee Chen. Clear the box. **Expect** all contacts.
2. `/clients`: search `harbour`. **Expect** only Harbour Build Pty Ltd, and the page number is 1.
3. `/cleaners`: search `Calloway`. **Expect** only Aimee Calloway. Then also pick a company in the company filter. **Expect** both narrow the rows.
4. `/areas` and `/items`: search a word from a description. **Expect** matching rows only, also from later pages.
5. Search `a"b`. **Expect** no error notification.

## Rollback

No migration or data change. Revert the commits in reverse order, or `git revert` each. Nothing is stored.

## Conventional commits

Branch: `feat/T3C-NNN-List-Search`. PR title: `feat(web): add search to five list pages`.

1. `docs(plans): add the List Search plan`
   - Stage: `.claude/plans/T3C-NNN-List-Search.md`
   - Footer: `Refs: T3C-NNN`
2. `feat(web): add a shared search box and filter helper`
   - Stage: `src/shared/search/searchFilters.ts`, `src/shared/search/SearchBar.tsx`
   - Body: the lists need the same word-by-word match and the same form, so it lives once in `src/shared/`.
   - Footer: `Refs: T3C-NNN`
3. `feat(web): search clients, contacts, cleaners, areas and items`
   - Stage: the five `*List.tsx` files from Step 3
   - Body: search runs in the database through Refine `onSearch`, so it covers every page.
   - Footer: `Refs: T3C-NNN`
4. `test(web): cover the list search`
   - Stage: `src/shared/search/searchFilters.test.ts`, `src/shared/search/SearchBar.test.tsx`, the three new `*List.test.tsx` files, and the edited `CleanerList.test.tsx` and `ClientList.test.tsx`
   - Footer: `Refs: T3C-NNN`
5. `docs(web): list the search folder in the README`
   - Stage: `README.md`
   - Footer: `Refs: T3C-NNN`

Each commit ends with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` after the `Refs:` line. Every commit leaves lint, `tsc` and Vitest green: commit 3 passes the Step 3 gate, commit 4 the Step 4 gate. The PR body ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
