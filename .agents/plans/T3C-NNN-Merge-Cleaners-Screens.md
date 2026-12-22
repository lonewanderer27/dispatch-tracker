# T3C-NNN Merge the Cleaners and Company cleaners screens into one "Cleaners" screen

> **Seed file names changed on 2026-12-03.** The seeds are now one file per table, numbered in load order, and `config.jsonc` lists them. Mapping from the old names used below: `02_reference_data.sql` is now `02_companies.sql`, `03_cleaning_types.sql`, `04_cleaning_statuses.sql`, `05_property_types.sql`, `06_areas.sql` and `07_items.sql`; `03_roster.sql` is now `08_clients.sql`, `09_contacts.sql`, `10_cleaners.sql` and `11_company_cleaners.sql`; `04_cleaning_jobs.sql` is now `12_properties.sql` to `16_cleaning_feedbacks.sql` (its clients and contacts moved to `08` and `09`); `05_cleaning_job_areas_items.sql` is now `17_cleaning_job_areas.sql` and `18_cleaning_job_items.sql`; `06_preferred_cleaners.sql` is now `19_preferred_cleaners.sql`. Where a step says to add rows to `02_reference_data.sql`, add them to the file for that table, or to a new file numbered after the tables it references and registered in `config.jsonc`. The body below is unchanged from when the plan was written.

> **Status: Draft, not approved.** Revised 2026-11-30 after the first implementation: Step 9 lists the follow-up changes and overrides the earlier steps where they differ. Step 10 moves the Create cleaner save into a database function. Step 11 adds editing of a cleaner's companies through a second function. Step 12 records the decision to keep removing links as a hard delete.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Stage explicit paths only.
>
> **Phases.** One phase: web code with its unit tests (Steps 1 to 6), then e2e (Step 7) and docs (Step 8). Each step group is its own commit; the list is in "Conventional commits".

## Why

Source: owner request in conversation (2026-11-30). No ticket yet, so `NNN`; rename the plan, the branch and the `Refs:` footer when one exists.

The sidebar has two cleaner screens that show the same people:

- **Cleaners** (`/cleaners`): Name, Last name, and an Actions column (Edit, Delete).
- **Company cleaners** (`/company-cleaners`): one row per cleaner, Name and Companies (pills, removable), a company filter.

The request: put the Actions column on the Company cleaners screen, delete the old Cleaners screen, and rename "Company cleaners" to "Cleaners". The result is one screen, `/cleaners`, with Name, Companies and Actions.

## Facts (verified 2026-11-30)

1. Branch `main` at `8013853`. The unmerged branch `feat/T3C-NNN-List-Search` also edits `CleanerList.tsx` and `CompanyCleanerList.tsx` (adds `SearchBar`) plus their tests. **Land this plan on `main` as it is; the List Search branch then needs a rebase and must add its `SearchBar` lines to the merged `CleanerList.tsx`.** Out of scope here.
2. `src/features/cleaners/` holds `routes.tsx` (resource `cleaners`, routes `/cleaners`, `/cleaners/create`, `/cleaners/edit/:id`) and `pages/CleanerList.tsx`, `pages/CleanerCreate.tsx`, `pages/CleanerEdit.tsx`. There are no tests in this folder.
3. `src/features/company-cleaners/` holds `routes.tsx` (resource `company_cleaners`, label `Company cleaners`, routes `/company-cleaners`, `/company-cleaners/create`), `companyFilter.ts` and its test, `pages/CompanyCleanerList.tsx` and its test, `pages/CompanyCleanerCreate.tsx` and its test.
4. `CompanyCleanerList.tsx` already reads the **`cleaners`** table (`useTable({ resource: 'cleaners', ... })`) with `meta.select` `'*, company_cleaners(id, company_id, companies(name, color_motif))'`. Only the page, route and label differ from `cleaners`. So the merged list belongs to the `cleaners` feature and resource.
5. `CompanyCleanerCreate.tsx` is the only way to link companies to a cleaner. It calls `useCreateMany` with `resource: 'company_cleaners'` and then `navigate('/company-cleaners')`. It is reached today from the `Create` button of the `company_cleaners` resource.
6. `src/app/features.ts` imports and lists both `cleanersFeature` (line 4 of the feature imports) and `companyCleanersFeature`. The sidebar order is the array order.
7. `FeatureModule` (`src/shared/featureModule.ts`) holds one `resource` per feature. After the merge `company_cleaners` is no longer a Refine resource. `useCreateMany` and `useDelete` pass the resource name to the data provider and do not need it registered.
8. `src/app/providers/accessControlProvider.ts` lists `'cleaners'` and `'company_cleaners'` in `ADMIN_WRITE_ONLY`. It only hides buttons. The database permissions (`supabase/migrations/0009_cleaners.sql`, `0010_company_cleaners.sql`) are unchanged by this plan. (Step 10 adds migration `0042`, a function only. No table or policy changes.)
9. `e2e/color-motifs.spec.ts` lines 84 to 98 open `/company-cleaners` and check the pill colours. No other e2e file mentions cleaners.
10. Text mentions: `README.md` lines 77 to 78 list `company-cleaners` among the features; `docs/architecture/0007-Color-Motifs.md` line 54 says "Company cleaners lists".
11. Existing list pages use `<List headerButtons={() => <CreateButton />}>` (for example `src/features/areas/pages/AreaList.tsx`).
12. Deleting a cleaner who is on a job assignment fails at the database (`cleaning_job_assignments.cleaner_id` has no cascade). The old Cleaners screen had the same behaviour. Unchanged.
13. (Verified in Step 9.) Before Step 9, `src/app/App.tsx` mounted no antd `App` wrapper. The static `Modal.confirm` in `CleanerList.tsx` therefore never rendered, so the X on a company tag did nothing.
14. (Verified in Step 9.) Before Step 9, `CleanerCreate.tsx` had no companies field. Companies could be linked only on the `/cleaners/link-companies` page.

## Decisions already made (do not reopen)

- The surviving feature folder is **`src/features/cleaners/`** with resource `cleaners`. The `company-cleaners` folder is deleted. Reason: the screen lists rows of the `cleaners` table, and Edit and Delete act on that table.
- Create and Edit cleaner pages stay (`/cleaners/create`, `/cleaners/edit/:id`). The Actions column's Edit button needs them, and the old screen was the only way to add a cleaner.
- ~~Linking companies keeps its own page, opened from an **Add companies** button in the list header.~~ Superseded in Step 9: the header has only **Create**. Companies are chosen on the Create cleaner form, which is the only way to link companies from the UI. The page `CompanyCleanerCreate` stays at `/cleaners/link-companies` and is reachable by URL only. Whether to delete it, or to add companies to the Edit form, is still open.
- Companies can be chosen when a cleaner is created (optional multi-select). The save is one call to the database function `create_and_assign_cleaners` (Step 10), which inserts the cleaner and its `company_cleaners` rows in one transaction. The first version (Step 9) made two requests, and a failed second request could leave a cleaner with no companies. That is fixed. The function is `security invoker`, so the existing RLS policies still decide who may create.
- The remove-company dialog uses the title `Remove {cleaner} from {company}?`, and it is shown through antd's `App.useApp()`, which needs the `<AntApp>` wrapper in `App.tsx`.
- Editing a cleaner's companies goes through `update_cleaner_and_companies` (Step 11). The Edit page now shows and changes the companies, so the earlier note that companies can't be added to existing cleaners no longer applies.
- Removing a company link is a hard delete (Step 12). Past jobs do not depend on the links, which the regression test proves.
- The merged list shows columns Name, Companies, Actions. The old "Last name" column is dropped: the list is still sorted by `last_name` ascending (initial sorter) and the Name column already shows it. Sorting by last name by clicking a header is lost; do not add it back.
- The sidebar entry is labelled `Cleaners` with the `UserOutlined` icon, in the slot `cleanersFeature` already has in `features.ts`.
- The old URL `/company-cleaners` is not redirected.
- No table, RLS or policy change. The one database change is the function in migration `0042` (Step 10). No new architecture doc (this is not a major architectural change).
- Files are moved with `git mv` so history follows them.

### Open question (does not block)

Should `/company-cleaners` redirect to `/cleaners` for bookmarks? Left out; add a `<Navigate>` route later if wanted.

## Out of scope

- The List Search branch (`feat/T3C-NNN-List-Search`) and its `SearchBar`.
- Any change to RLS, permissions or `app_permissions`, and any change to an existing table. Step 10 adds one function in `supabase/migrations/0042_create_and_assign_cleaners.sql` and its pgTAP test.
- Soft delete of company links (`deleted_at`). Step 12 keeps the hard delete. A soft delete needs its own plan and a new requirement (an audit trail).
- Editing the other plans in `.claude/plans/` (the Company Cleaners plans are records).

## Steps

### Step 0. Branch and baseline

```bash
git switch main
git pull --ff-only
git switch -c feat/T3C-NNN-Merge-Cleaners-Screens
git status --short
pnpm vitest run src/features/cleaners src/features/company-cleaners
```

Expect: `git status --short` lists only untracked `.claude/plans/*` files (no `src/` changes). Vitest passes: 3 test files (`companyFilter.test.ts`, `CompanyCleanerList.test.tsx`, `CompanyCleanerCreate.test.tsx`), all green.

### Step 1. Move the files (shell)

```bash
git rm src/features/cleaners/pages/CleanerList.tsx
git mv src/features/company-cleaners/companyFilter.ts src/features/cleaners/companyFilter.ts
git mv src/features/company-cleaners/companyFilter.test.ts src/features/cleaners/companyFilter.test.ts
git mv src/features/company-cleaners/pages/CompanyCleanerList.tsx src/features/cleaners/pages/CleanerList.tsx
git mv src/features/company-cleaners/pages/CompanyCleanerList.test.tsx src/features/cleaners/pages/CleanerList.test.tsx
git mv src/features/company-cleaners/pages/CompanyCleanerCreate.tsx src/features/cleaners/pages/CompanyCleanerCreate.tsx
git mv src/features/company-cleaners/pages/CompanyCleanerCreate.test.tsx src/features/cleaners/pages/CompanyCleanerCreate.test.tsx
git rm src/features/company-cleaners/routes.tsx
ls src/features/company-cleaners 2>&1
```

Expect: the last command prints `ls: src/features/company-cleaners: No such file or directory` (git removes the empty folders). `src/features/cleaners/pages/` now holds `CleanerCreate.tsx`, `CleanerEdit.tsx`, `CleanerList.tsx`, `CleanerList.test.tsx`, `CompanyCleanerCreate.tsx`, `CompanyCleanerCreate.test.tsx`.

> **Note on Steps 2 to 6c:** these describe the first implementation. Its `CleanerList.tsx` has an **Add companies** button, and its `CleanerList.test.tsx` has 6 tests. Step 9 replaces both, so the current files are not identical to the code below.

### Step 2. Replace `src/features/cleaners/pages/CleanerList.tsx` (full file)

The file is currently the old `CompanyCleanerList` (moved in Step 1). Overwrite it with:

```tsx
import { useState } from 'react'
import { useDelete, useList } from '@refinedev/core'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { Button, Modal, Select, Space, Table, Typography } from 'antd'
import { useNavigate } from 'react-router'
import type { CleanerCompanyLink, CleanerWithCompanies, Company } from '@/types/db'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { matchesCompanyFilter, NO_COMPANY } from '@/features/cleaners/companyFilter'

// One row per cleaner. Each company a cleaner works for is a tag, and removing the tag removes
// that link. Companies are added on the "Add companies" page. Edit and Delete act on the cleaner.
export function CleanerList() {
  const navigate = useNavigate()
  const [companyFilter, setCompanyFilter] = useState<string[]>([])
  const { tableProps } = useTable<CleanerWithCompanies>({
    resource: 'cleaners',
    pagination: { mode: 'off' },
    meta: { select: '*, company_cleaners(id, company_id, companies(name, color_motif))' },
    sorters: { initial: [{ field: 'last_name', order: 'asc' }] },
  })
  const { result: companies } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
  })
  const { mutate: removeLink } = useDelete()

  const filterOptions = [
    { label: 'No company', value: NO_COMPANY },
    ...companies.data.map((company) => ({ label: company.name, value: company.id })),
  ]
  const rows = (tableProps.dataSource ?? []).filter((cleaner) =>
    matchesCompanyFilter(cleaner, companyFilter),
  )

  const confirmRemove = (link: CleanerCompanyLink, cleanerName: string) => {
    Modal.confirm({
      title: `Remove ${link.companies?.name ?? 'this company'} from ${cleanerName}?`,
      okText: 'Remove',
      okButtonProps: { danger: true },
      onOk: () => {
        removeLink({ resource: 'company_cleaners', id: link.id, invalidates: ['all'] })
      },
    })
  }

  return (
    <List
      headerButtons={() => (
        <>
          <CreateButton resource="cleaners" />
          <Button
            onClick={() => {
              void navigate('/cleaners/link-companies')
            }}
          >
            Add companies
          </Button>
        </>
      )}
    >
      <Space style={{ marginBottom: 16 }} wrap>
        <Select
          mode="multiple"
          allowClear
          placeholder="Filter by company"
          style={{ minWidth: 320 }}
          value={companyFilter}
          onChange={setCompanyFilter}
          options={filterOptions}
        />
      </Space>
      <Table {...tableProps} dataSource={rows} pagination={false} rowKey="id">
        <Table.Column<CleanerWithCompanies>
          title="Name"
          render={(_, record) =>
            [record.first_name, record.middle_name, record.last_name].filter(Boolean).join(' ')
          }
        />
        <Table.Column<CleanerWithCompanies>
          title="Companies"
          render={(_, record) => {
            const name = [record.first_name, record.last_name].join(' ')
            if (record.company_cleaners.length === 0) {
              return <Typography.Text type="secondary">No company</Typography.Text>
            }
            return (
              <Space wrap>
                {record.company_cleaners.map((link) => (
                  <CompanyTag
                    key={link.id}
                    company={link.companies}
                    closable
                    onClose={(event) => {
                      event.preventDefault()
                      confirmRemove(link, name)
                    }}
                  />
                ))}
              </Space>
            )
          }}
        />
        <Table.Column<CleanerWithCompanies>
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" resource="cleaners" recordItemId={record.id} />
              <DeleteButton hideText size="small" resource="cleaners" recordItemId={record.id} />
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
```

Gate: `pnpm exec tsc -b 2>&1 | head -20`
Expect: errors only about the missing exports/imports that Steps 3 and 4 fix (`@/features/company-cleaners/...` imports in the test files, `routes.tsx` still importing the old list). No error inside `CleanerList.tsx` itself.

### Step 3. Edit `src/features/cleaners/pages/CompanyCleanerCreate.tsx`

Two edits.

1. Find `<Create` followed by a newline and `      saveButtonProps={{`. Replace the opening so a title is added:

   Find:
   ```
       <Create
         saveButtonProps={{
   ```
   Replace with:
   ```
       <Create
         resource="cleaners"
         title="Add companies"
         saveButtonProps={{
   ```

2. Find `void navigate('/company-cleaners')`. Replace with `void navigate('/cleaners')`.

Gate: `grep -n "company-cleaners" src/features/cleaners/pages/CompanyCleanerCreate.tsx`
Expect: no output.

### Step 4. Edit `src/features/cleaners/routes.tsx` (full file)

```tsx
import { UserOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { CleanerList } from '@/features/cleaners/pages/CleanerList'
import { CleanerCreate } from '@/features/cleaners/pages/CleanerCreate'
import { CleanerEdit } from '@/features/cleaners/pages/CleanerEdit'
import { CompanyCleanerCreate } from '@/features/cleaners/pages/CompanyCleanerCreate'

export const cleanersFeature: FeatureModule = {
  resource: {
    name: 'cleaners',
    list: '/cleaners',
    create: '/cleaners/create',
    edit: '/cleaners/edit/:id',
    meta: { label: 'Cleaners', icon: <UserOutlined /> },
  },
  routes: (
    <Route path="/cleaners">
      <Route index element={<CleanerList />} />
      <Route path="create" element={<CleanerCreate />} />
      <Route path="edit/:id" element={<CleanerEdit />} />
      <Route path="link-companies" element={<CompanyCleanerCreate />} />
    </Route>
  ),
}
```

Gate: `git diff --stat src/features/cleaners/routes.tsx`
Expect: one file, 2 insertions (the import and the `link-companies` route), 0 deletions.

### Step 5. Edit `src/app/features.ts`

Remove two lines.

1. Find and delete: `import { companyCleanersFeature } from '@/features/company-cleaners/routes'`
2. Find and delete: `  companyCleanersFeature,`

Gate: `grep -rn "company-cleaners\|companyCleanersFeature" src | grep -v "resource: 'company_cleaners'"`
Expect: only matches in the two test files moved in Step 1 (their import lines and, in `CompanyCleanerCreate.test.tsx`, the `navigate` assertion). Steps 6 fixes them.

### Step 6. Update the unit tests

**6a. `src/features/cleaners/companyFilter.test.ts`**: find `'@/features/company-cleaners/companyFilter'`, replace with `'@/features/cleaners/companyFilter'`.

**6b. `src/features/cleaners/pages/CompanyCleanerCreate.test.tsx`**: three edits.
- Find `'@/features/company-cleaners/pages/CompanyCleanerCreate'`, replace with `'@/features/cleaners/pages/CompanyCleanerCreate'`.
- Find `expect(navigate).toHaveBeenCalledWith('/company-cleaners')`, replace with `expect(navigate).toHaveBeenCalledWith('/cleaners')`.
- The mocked `Create` is typed `({ children, saveButtonProps })`. It ignores the new `resource` and `title` props, so no mock change is needed.

**6c. Replace `src/features/cleaners/pages/CleanerList.test.tsx` (full file).** It is the old `CompanyCleanerList` test (moved in Step 1):

```tsx
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Modal } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerList } from '@/features/cleaners/pages/CleanerList'
import type { CleanerWithCompanies } from '@/types/db'

const useTable = vi.fn()
const removeLink = vi.fn()
const navigate = vi.fn()

vi.mock('@refinedev/antd', () => ({
  List: ({
    children,
    headerButtons,
  }: {
    children: ReactNode
    headerButtons?: () => ReactNode
  }) => (
    <div>
      {headerButtons?.()}
      {children}
    </div>
  ),
  CreateButton: () => <button>Create</button>,
  EditButton: ({ recordItemId }: { recordItemId: string }) => <button>Edit {recordItemId}</button>,
  DeleteButton: ({ recordItemId }: { recordItemId: string }) => (
    <button>Delete {recordItemId}</button>
  ),
  useTable: (options: unknown) => useTable(options) as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: [{ id: 'co1', name: 'The Tidy Team' }] } }),
  useDelete: () => ({ mutate: removeLink }),
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))

const rows: CleanerWithCompanies[] = [
  {
    id: 'k1',
    first_name: 'Zed',
    middle_name: null,
    last_name: 'Adams',
    company_cleaners: [
      {
        id: 'l1',
        cleaner_id: 'k1',
        company_id: 'co1',
        companies: { name: 'The Tidy Team', color_motif: 'red' },
      },
      {
        id: 'l2',
        cleaner_id: 'k1',
        company_id: 'co2',
        companies: { name: 'Total Home Care', color_motif: 'cyan' },
      },
    ],
  },
  { id: 'k2', first_name: 'Amy', middle_name: null, last_name: 'Brown', company_cleaners: [] },
]

beforeEach(() => {
  vi.clearAllMocks()
  useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
})

describe('CleanerList', () => {
  it('asks for the company name and colour with each link', () => {
    render(<CleanerList />)
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'cleaners',
        meta: { select: '*, company_cleaners(id, company_id, companies(name, color_motif))' },
      }),
    )
  })

  it('shows each company of a cleaner as a pill in its colour', () => {
    render(<CleanerList />)
    const row = screen.getByRole('row', { name: /Zed Adams/ })
    expect(within(row).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    expect(within(row).getByText('Total Home Care')).toHaveClass('ant-tag-cyan')
  })

  it('says so when a cleaner works for no company', () => {
    render(<CleanerList />)
    expect(
      within(screen.getByRole('row', { name: /Amy Brown/ })).getByText('No company'),
    ).toBeInTheDocument()
  })

  it('gives every cleaner Edit and Delete buttons in the Actions column', () => {
    render(<CleanerList />)
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument()
    const row = screen.getByRole('row', { name: /Zed Adams/ })
    expect(within(row).getByRole('button', { name: 'Edit k1' })).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Delete k1' })).toBeInTheDocument()
  })

  it('opens the Add companies page from the header', async () => {
    render(<CleanerList />)
    await userEvent.click(screen.getByRole('button', { name: 'Add companies' }))
    expect(navigate).toHaveBeenCalledWith('/cleaners/link-companies')
  })

  it('asks for confirmation before removing a company link, then removes it', async () => {
    // antd's static Modal.confirm does not render under React 19 in jsdom, so check what it is given.
    const confirm = vi.spyOn(Modal, 'confirm').mockReturnValue({
      destroy: vi.fn(),
      update: vi.fn(),
    })
    render(<CleanerList />)
    const row = screen.getByRole('row', { name: /Zed Adams/ })
    const pill = within(row).getByText('The Tidy Team').closest('.ant-tag')
    expect(pill).not.toBeNull()
    await userEvent.click(within(pill as HTMLElement).getByRole('img', { name: /close/i }))

    expect(removeLink).not.toHaveBeenCalled()
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Remove The Tidy Team from Zed Adams?', okText: 'Remove' }),
    )
    const options = confirm.mock.calls[0]?.[0]
    options?.onOk?.()
    expect(removeLink).toHaveBeenCalledWith({
      resource: 'company_cleaners',
      id: 'l1',
      invalidates: ['all'],
    })
  })
})
```

Gate: `pnpm vitest run src/features/cleaners && pnpm exec tsc -b && pnpm exec eslint src/features/cleaners src/app && pnpm exec prettier --check src/features/cleaners src/app`
Expect: Vitest 3 files pass (`companyFilter.test.ts`, `CleanerList.test.tsx` with 6 tests, `CompanyCleanerCreate.test.tsx`); `tsc` prints nothing; ESLint prints nothing; Prettier prints `All matched files use Prettier code style!`. If Prettier reports a file, run `pnpm exec prettier --write` on **that file only**.

Then run the full unit suite: `pnpm test`
Expect: all Vitest files pass.

Commit 1 only when the user asks (see "Conventional commits"). Stage with `git add src/features/cleaners src/features/company-cleaners src/app/features.ts`; the second path stages the deletions and moves. Commits 2 and 3 follow Steps 7 and 8; commit 4 is this plan file.

### Step 7. Update the e2e test (`e2e/color-motifs.spec.ts`)

Two edits.

1. Find `test('the Clients and Company cleaners lists show companies as coloured pills', async ({`. Replace `Company cleaners lists` with `Cleaners lists` so the line reads `test('the Clients and Cleaners lists show companies as coloured pills', async ({`.
2. Find `await page.goto('/company-cleaners')`. Replace with `await page.goto('/cleaners')`.

Gate: `pnpm exec playwright test e2e/color-motifs.spec.ts` (needs `pnpm db:start` running)
Expect: all tests in the file pass, including the renamed one.

### Step 8. Update the docs

1. `README.md` lines 77 to 78. Find:
   ```
     features/<feature>/          one folder per feature: areas, cleaners, cleaning-jobs, cleaning-statuses,
                                  cleaning-types, clients, companies, company-cleaners, contacts, dashboard,
   ```
   Replace `companies, company-cleaners, contacts, dashboard,` with `companies, contacts, dashboard,` and keep the existing alignment of the rest. The Prettier check below does not cover this alignment, so check it by eye.
2. `docs/architecture/0007-Color-Motifs.md` line 54. Find `the Companies, Clients, Company cleaners and Cleaning Jobs lists`. Replace with `the Companies, Clients, Cleaners and Cleaning Jobs lists`.

Gate: `grep -rn "company-cleaners\|Company cleaners" README.md docs e2e src`
Expect: no output.

Final gate: `pnpm test:all`
Expect: lint, typecheck, vitest, pgTAP, Deno and Playwright all pass. Then open `http://localhost:5173/cleaners` signed in as an Admin and check by eye: sidebar shows one `Cleaners` entry (no `Company cleaners`); the table has Name, Companies and Actions; Edit opens `/cleaners/edit/<id>`; Create opens `/cleaners/create`; the list header has only **Create** (no Add companies button); Create cleaner has a Companies field, and saving with companies returns to `/cleaners`; the X on a company tag asks `Remove {cleaner} from {company}?` and removes the pill on Remove.

### Step 9. Follow-up changes (after the first implementation)

Made in the same working tree, before commit 1. Each part below overrides the matching earlier text.

**9a. Remove the Add companies button (`src/features/cleaners/pages/CleanerList.tsx`).**
- Imports: replace `import { Button, Modal, Select, Space, Table, Typography } from 'antd'` with `import { App, Select, Space, Table, Typography } from 'antd'`. Delete the line `import { useNavigate } from 'react-router'`.
- Delete the line `  const navigate = useNavigate()`. Add as the first line of the component body:
  ```tsx
    // Static Modal.confirm has no antd context, so its dialog never shows. The hook uses the <AntApp> in App.tsx.
    const { modal } = App.useApp()
  ```
- Replace the whole `headerButtons` prop (the `() => ( <> ... </> )` block) with `headerButtons={() => <CreateButton resource="cleaners" />}`.
- In `confirmRemove`, replace `    Modal.confirm({` with `    modal.confirm({`, and replace the title line with `      title: \`Remove ${cleanerName} from ${link.companies?.name ?? 'this company'}?\`,`.
- Replace the two comment lines above the component with: `// One row per cleaner. Each company a cleaner works for is a tag, and removing the tag removes` / `// that link. Companies are chosen when a cleaner is created. Edit and Delete act on the cleaner.`

**9b. Show the dialog through antd's App (`src/app/App.tsx`).**
1. Find `import { ConfigProvider } from 'antd'`, replace with `import { App as AntApp, ConfigProvider } from 'antd'`.
2. Find `    <ConfigProvider theme={brandTheme}>`, and add `      <AntApp>` on the next line.
3. Find `    </ConfigProvider>`, and add `      </AntApp>` on the line before it.
4. Run `pnpm exec prettier --write src/app/App.tsx` to re-indent the wrapped tree.

**9c. Companies on the Create cleaner form (`src/features/cleaners/pages/CleanerCreate.tsx`, full file).** Superseded by Step 10: the file now calls the RPC. The code below is the first version, kept as the record.

```tsx
import { useCreate, useCreateMany } from '@refinedev/core'
import { Create, useSelect } from '@refinedev/antd'
import { Form, Input, Select } from 'antd'
import { useNavigate } from 'react-router'
import type { Company, TablesInsert } from '@/types/db'

type FormValues = TablesInsert<'cleaners'> & { company_ids?: string[] }

export function CleanerCreate() {
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const { mutate: createCleaner, mutation: cleanerMutation } = useCreate()
  const { mutate: createLinks, mutation: linkMutation } = useCreateMany()
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  return (
    <Create
      resource="cleaners"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: cleanerMutation.isPending || linkMutation.isPending,
      }}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={({ company_ids = [], ...cleaner }) => {
          createCleaner(
            { resource: 'cleaners', values: cleaner },
            {
              onSuccess: ({ data }) => {
                if (company_ids.length === 0) {
                  void navigate('/cleaners')
                  return
                }
                createLinks(
                  {
                    resource: 'company_cleaners',
                    values: company_ids.map((company_id) => ({ cleaner_id: data.id, company_id })),
                  },
                  {
                    onSuccess: () => {
                      void navigate('/cleaners')
                    },
                  },
                )
              },
            },
          )
        }}
      >
        <Form.Item
          label="First name"
          name="first_name"
          rules={[
            { required: true, whitespace: true, message: 'First name is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input placeholder="First name" autoFocus />
        </Form.Item>
        <Form.Item
          label="Middle name"
          name="middle_name"
          normalize={(value: string | undefined) => (value?.trim() ? value.trim() : null)}
          rules={[{ max: 100, message: 'Keep it under 100 characters' }]}
        >
          <Input placeholder="Optional" />
        </Form.Item>
        <Form.Item
          label="Last name"
          name="last_name"
          rules={[
            { required: true, whitespace: true, message: 'Last name is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input placeholder="Last name" />
        </Form.Item>
        <Form.Item label="Companies" name="company_ids">
          <Select {...companySelectProps} mode="multiple" placeholder="Optional" />
        </Form.Item>
      </Form>
    </Create>
  )
}
```

**9d. Tests.**
- `src/features/cleaners/pages/CleanerList.test.tsx`: delete `import { Modal } from 'antd'`, `const navigate = vi.fn()`, the `vi.mock('react-router', ...)` line, and the test `opens the Add companies page from the header`. Replace the `vi.spyOn(Modal, 'confirm')` block (and its comment) with this, placed before `const useTable = vi.fn()`:
  ```tsx
  const { confirm } = vi.hoisted(() => ({
    confirm: vi.fn<(options: { title: string; onOk?: () => void }) => void>(),
  }))
  // The dialog comes from App.useApp(); the test checks what it is asked to show.
  vi.mock('antd', async (importOriginal) => {
    const antd = await importOriginal<typeof import('antd')>()
    return { ...antd, App: { ...antd.App, useApp: () => ({ modal: { confirm } }) } }
  })
  ```
  Change the expected title to `'Remove Zed Adams from The Tidy Team?'`. The file now has 5 tests.
- `src/features/cleaners/pages/CleanerCreate.test.tsx` (new, full file):

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerCreate } from '@/features/cleaners/pages/CleanerCreate'

const createCleaner = vi.fn()
const createLinks = vi.fn()
const navigate = vi.fn()

vi.mock('@refinedev/antd', () => ({
  Create: ({
    children,
    saveButtonProps,
  }: {
    children: ReactNode
    saveButtonProps: { onClick: () => void }
  }) => (
    <div>
      {children}
      <button onClick={saveButtonProps.onClick}>Save</button>
    </div>
  ),
  useSelect: () => ({
    selectProps: {
      options: [
        { label: 'The Tidy Team', value: 'co1' },
        { label: 'Total Home Care', value: 'co2' },
      ],
    },
  }),
}))
vi.mock('@refinedev/core', () => ({
  useCreate: () => ({ mutate: createCleaner, mutation: { isPending: false } }),
  useCreateMany: () => ({ mutate: createLinks, mutation: { isPending: false } }),
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))

beforeEach(() => {
  vi.clearAllMocks()
})

async function fillName() {
  await userEvent.type(screen.getByLabelText('First name'), 'Tina')
  await userEvent.type(screen.getByLabelText('Last name'), 'Moran')
}

describe('CleanerCreate', () => {
  it('creates the cleaner, then one link per chosen company, then returns to the list', async () => {
    render(<CleanerCreate />)
    await fillName()
    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createCleaner).toHaveBeenCalledTimes(1)
    })
    const [cleanerRequest, cleanerCallbacks] = createCleaner.mock.calls[0] as [
      unknown,
      { onSuccess: (result: { data: { id: string } }) => void },
    ]
    // company_ids is a form field, not a column, so it must not reach the cleaners insert.
    expect(cleanerRequest).toEqual({
      resource: 'cleaners',
      values: { first_name: 'Tina', last_name: 'Moran' },
    })

    cleanerCallbacks.onSuccess({ data: { id: 'k9' } })
    expect(createLinks).toHaveBeenCalledWith(
      {
        resource: 'company_cleaners',
        values: [
          { cleaner_id: 'k9', company_id: 'co1' },
          { cleaner_id: 'k9', company_id: 'co2' },
        ],
      },
      expect.any(Object),
    )
  })

  it('saves a cleaner with no companies without creating any links', async () => {
    render(<CleanerCreate />)
    await fillName()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createCleaner).toHaveBeenCalledTimes(1)
    })
    const [, cleanerCallbacks] = createCleaner.mock.calls[0] as [
      unknown,
      { onSuccess: (result: { data: { id: string } }) => void },
    ]
    cleanerCallbacks.onSuccess({ data: { id: 'k9' } })

    expect(createLinks).not.toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith('/cleaners')
  })
})
```

**9e. Gate.**
Run `pnpm exec prettier --write src/app/App.tsx src/features/cleaners/pages/CleanerCreate.tsx src/features/cleaners/pages/CleanerCreate.test.tsx src/features/cleaners/pages/CleanerList.tsx src/features/cleaners/pages/CleanerList.test.tsx`, then `pnpm vitest run src/features/cleaners src/app && pnpm exec tsc -b && pnpm exec eslint src/app src/features/cleaners && pnpm exec prettier --check src/app src/features/cleaners`
Expect: Vitest passes (cleaners folder: `CleanerList.test.tsx` 5 tests, `CleanerCreate.test.tsx` 2 tests, plus the existing files); `tsc` and ESLint print nothing; Prettier reports all files formatted.

Then `pnpm test:all`. Expect: exit 0, 160 unit tests, 20 Playwright tests.

Then the browser check, signed in as an Admin on `/cleaners`. Expect: the X on a company tag opens `Remove {cleaner} from {company}?`; Remove sends `DELETE /rest/v1/company_cleaners?id=...` (204) and the pill disappears.

**Local data caveat.** The browser check deletes a seeded link. The colour-motif e2e test expects every seeded cleaner to keep both The Tidy Team and Total Home Care. Restore the link with the seed's own insert (`supabase/seeds/03_roster.sql`, the `insert into public.company_cleaners` statement, which is safe to re-run because of `on conflict do nothing`), run through `docker exec supabase_db_dispatch-tracker psql -U postgres -d postgres`.

### Step 10. Save new cleaners through a database function (migration `0042`)

Why: the Step 9 save was two requests and could leave a cleaner with no companies. One function call now saves both in one transaction, so a failed company link also rolls back the cleaner.

**10a. Migration.** New file `supabase/migrations/0042_create_and_assign_cleaners.sql`, full file:

```sql
-- 0042_create_and_assign_cleaners: add a cleaner and link the companies they work for in one call.

-- Inserts the cleaner, then one company_cleaners row per distinct company, and returns the new id.
-- A plpgsql function runs as one transaction, so if any insert fails (for example a company id
-- that does not exist) the cleaner is not saved either.
-- security invoker: the inserts run as the caller, so the RLS policies on cleaners and
-- company_cleaners decide who may create. A User gets an error and nothing is saved.
create or replace function public.create_and_assign_cleaners(
  p_first_name  text,
  p_last_name   text,
  p_middle_name text default null,
  p_company_ids uuid[] default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cleaner_id uuid;
begin
  insert into public.cleaners (first_name, middle_name, last_name)
  values (p_first_name, p_middle_name, p_last_name)
  returning id into v_cleaner_id;

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct v_cleaner_id, company_id
  from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id;

  return v_cleaner_id;
end;
$$;

revoke execute on function public.create_and_assign_cleaners(text, text, text, uuid[]) from public, anon;
grant  execute on function public.create_and_assign_cleaners(text, text, text, uuid[]) to authenticated;
```

Gate: `pnpm exec supabase migration up` (on a fresh local database, `pnpm db:reset` also applies it).
Expect: `Migrations applied`. Then `docker exec supabase_db_dispatch-tracker psql -U postgres -d postgres -c "select prosecdef from pg_proc where proname='create_and_assign_cleaners';"` prints `f` (security invoker).

**10b. pgTAP.** New file `supabase/tests/database/create_and_assign_cleaners.test.sql`, committed in `9fccdf5`. It has 7 assertions: anon refused; an Admin creates with a duplicate company id and gets one link per distinct company; a User is refused (`42501`) and saves nothing; an unknown company id (`23503`) saves no cleaner.
Gate: `pnpm test:db`. Expect: 33 files, `Result: PASS`, 476 tests.

**10c. Types.** `pnpm db:types` (or `pnpm db:reset`). Expect: `src/types/database.types.ts` gains 3 lines for `create_and_assign_cleaners`, with `p_company_ids` and `p_middle_name` optional.

**10d. Web.**
- `src/features/cleaners/api.ts` (new, full file in commit `a507bd3`). It has `createCleanerWithCompanies(client, input)`, which calls `client.rpc('create_and_assign_cleaners', …)` and passes `p_middle_name: input.middle_name ?? undefined`, so a missing middle name becomes `null` in the database.
- `src/features/cleaners/pages/CleanerCreate.tsx` calls that function from `save(values)`. On success it calls `useInvalidate` for the `cleaners` list and navigates to `/cleaners`. On error it shows `App.useApp().message.error(...)` and stays on the form. Full files in commit `a507bd3`.
- `CleanerCreate.test.tsx` mocks the API function, `useInvalidate`, `useNavigate`, and `App.useApp`. It has 3 tests: success with companies, success with none, and refused save.

Gate: `pnpm vitest run src/features/cleaners && pnpm exec tsc -b && pnpm exec eslint src/features/cleaners && pnpm exec prettier --check src/features/cleaners`
Expect: 4 test files, 16 tests pass; `tsc` and ESLint print nothing; Prettier reports all files formatted. (`supabase/tests/*.sql` is not checked by Prettier, which has no SQL parser.)

**10e. Browser check.** Signed in as an Admin, open `/cleaners/create`, enter a first and last name, choose a company, and press **Save**. Expect: `POST /rest/v1/rpc/create_and_assign_cleaners` returns 200 with the new id; the app goes to `/cleaners`; the new row shows the company.
Then delete the test cleaner (`delete from public.cleaners where first_name = '…'`), because the check writes to the local seed data.

Final gate: `pnpm test:all`. Expect: exit 0, with 161 unit tests, 476 pgTAP tests in 33 files, 6 Deno tests and 20 Playwright tests.

### Step 11. Edit a cleaner's companies (migration `0043`)

Why: after a cleaner was created, their companies could not be changed from the UI. The Edit page now shows the current companies and saves changes through one function, `update_cleaner_and_companies`, which works like the create function in Step 10.

**11a. Migration.** New file `supabase/migrations/0043_update_cleaner_and_companies.sql`, committed in `4c135ff`. Full file:

```sql
-- 0043_update_cleaner_and_companies: change a cleaner's names and the companies they work for in one call.

-- Updates the cleaner, removes the company links that are no longer in the list, and adds the new
-- ones. A plpgsql function runs as one transaction, so if any step fails the names and the links
-- are both left as they were.
-- security invoker: the statements run as the caller, so the RLS policies on cleaners and
-- company_cleaners decide who may change them.
-- RLS on update hides rows instead of raising an error. So the function checks that the cleaner
-- row was changed, and raises insufficient_privilege (42501) if not. Without that check, a User
-- would get no error and the links would still be removed or added.
create or replace function public.update_cleaner_and_companies(
  p_cleaner_id  uuid,
  p_first_name  text,
  p_last_name   text,
  p_middle_name text default null,
  p_company_ids uuid[] default '{}'
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.cleaners
     set first_name  = p_first_name,
         middle_name = p_middle_name,
         last_name   = p_last_name
   where id = p_cleaner_id;

  if not found then
    raise exception 'Cleaner % not found or not allowed to change', p_cleaner_id
      using errcode = '42501';
  end if;

  delete from public.company_cleaners
   where cleaner_id = p_cleaner_id
     and company_id <> all (coalesce(p_company_ids, '{}'::uuid[]));

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct p_cleaner_id, company_id
  from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id
  on conflict (cleaner_id, company_id) do nothing;
end;
$$;

revoke execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[]) from public, anon;
grant  execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[]) to authenticated;
```

Gate: `pnpm exec supabase migration up`. Expect: `Migrations applied`. Then `select prosecdef from pg_proc where proname='update_cleaner_and_companies';` prints `f` (security invoker).

**11b. pgTAP.** New file `supabase/tests/database/update_cleaner_and_companies.test.sql`, committed in `4c135ff`. 9 assertions: anon refused; an Admin renames a cleaner and replaces their links; a User is refused (`42501`) and the name stays the same; an unknown company id (`23503`) leaves the name and the links as they were.
Gate: `pnpm test:db`. Expect: `Result: PASS`.

**11c. Types.** `pnpm db:types`. Expect: `src/types/database.types.ts` gains 3 lines, in commit `4c135ff`.

**11d. Web.** Committed in `8b57262`.
- `src/features/cleaners/api.ts` adds `updateCleanerWithCompanies(client, { id, ... })`, which calls the RPC with `p_cleaner_id`.
- `src/features/cleaners/pages/CleanerEdit.tsx` loads the cleaner with `useOne`, using `meta.select` `'*, company_cleaners(company_id)'`. The form mounts once the record has loaded, with the current company ids as initial values. Save calls the API function, invalidates the `cleaners` list and detail, and goes to `/cleaners`. An error shows through `App.useApp().message` and the page stays open.
- `src/features/cleaners/pages/CleanerEdit.test.tsx` has 3 tests: current companies are selected; removing one and adding another saves the right ids; a refused save stays on the page.

Gate: `pnpm vitest run src/features/cleaners && pnpm exec tsc -b && pnpm exec eslint src/features/cleaners && pnpm exec prettier --check src/features/cleaners`. Expect: 5 test files, 19 tests pass; `tsc` and ESLint print nothing; Prettier reports all files formatted.

**11e. Browser check.** Signed in as an Admin, create a throwaway cleaner with one company, then open `/cleaners/edit/<id>`. Remove the company, add a different one, change the last name, and press **Save**. Expect: `POST /rest/v1/rpc/update_cleaner_and_companies` returns 204; the app goes to `/cleaners`; the database has only the new company for that cleaner. Then delete the throwaway cleaner.

## Step 12. Removing a company link keeps past jobs (no schema change)

Decision: removing a company from a cleaner stays a **hard delete** of the `company_cleaners` row. This was reviewed (Opus, 2026-11-30) before deciding. Findings, checked in the migrations:
- A job's company comes from its client (`0036`), and its cleaners come from `cleaning_job_assignments`, which reference `cleaners`, not the link. No job function (`0028`, `0036`) reads `company_cleaners`.
- So removing a link does not change any past job. The links are only read by the cleaner list, the cleaner edit page, and the create and update functions.
- A soft delete (`deleted_at`) was considered. It would need a partial unique index, `on conflict` changes in `0042` and `0043`, and filtered reads. It would only add an audit trail of who worked for which company and when. That is a new requirement and needs its own plan.

**12a. pgTAP regression test.** New file `supabase/tests/database/remove_cleaner_company_keeps_jobs.test.sql`, committed in `51c939f`. It takes snapshots of `get_cleaning_jobs` and `get_cleaners_for_cleaning_job_id` for a job whose cleaner works for the job's company, removes the link as an Admin, and checks that the results are unchanged. It has 6 assertions, including one that the snapshot is not empty, so an empty comparison cannot pass.
Gate: `pnpm test:db`. Expect: `Result: PASS`.

**Not covered.** A client moved to another company, or a company renamed, changes how past jobs show. That is a separate question. The option is to store `company_id` on each `cleaning_jobs` row at creation time.

Final gate: `pnpm test:all`. Expect: exit 0, with 164 unit tests, 491 pgTAP tests in 35 files, 6 Deno tests and 20 Playwright tests.

## Rollback

The Step 9 changes need no migration. Undo them with `git revert` of the Step 9 code commit (`f19efac`) and its docs commit.

Migration `0042` is a function, so `git revert` does not drop it from a database that has already applied it. To undo it there, add a new migration that runs `drop function if exists public.create_and_assign_cleaners(text, text, text, uuid[]);`, then revert commit `a507bd3` (web) so the form no longer calls it. Reverting `9fccdf5` (the migration) alone leaves the function in place, so revert it only together with the new drop migration. The moves are `git mv`, so reverting the code commit restores the old folders.

Migration `0043` follows the same rule. To undo it on an environment that has applied it, revert `8b57262` (web) first, then add a new migration that runs `drop function if exists public.update_cleaner_and_companies(uuid, text, text, text, uuid[]);`. Step 12 adds no schema, so its test (`51c939f`) can be reverted on its own.

## Conventional commits

Branch: `feat/T3C-NNN-Merge-Cleaners-Screens` (from `main`).

1. Subject: `refactor(web): merge Company cleaners into the Cleaners screen`
   Files staged: `src/features/cleaners`, `src/features/company-cleaners`, `src/app/features.ts`, `src/app/App.tsx` (Step 9 adds `App.tsx`; the follow-up changes are part of this commit)
   Body: `One screen lists cleaners with their companies and the Edit and Delete actions. Linking companies moves to /cleaners/link-companies.`
   Footer: `Refs: T3C-NNN` then `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
2. Subject: `test(e2e): open the merged Cleaners list in the color motif test`
   Files staged: `e2e/color-motifs.spec.ts`
   Footer: `Refs: T3C-NNN` then the `Co-Authored-By` line.
3. Subject: `docs(web): drop Company cleaners from the README and color motif doc`
   Files staged: `README.md`, `docs/architecture/0007-Color-Motifs.md`
   Footer: `Refs: T3C-NNN` then the `Co-Authored-By` line.
4. Subject: `docs(plans): add the Merge Cleaners Screens plan`
   Files staged: `.claude/plans/T3C-NNN-Merge-Cleaners-Screens.md`
   Footer: `Refs: T3C-NNN` then the `Co-Authored-By` line.

5. Subject: `feat(db): add create_and_assign_cleaners for one-step cleaner saves` (Step 10, done in `9fccdf5`)
   Files staged: `supabase/migrations/0042_create_and_assign_cleaners.sql`, `supabase/tests/database/create_and_assign_cleaners.test.sql`, `src/types/database.types.ts`
   Footer: `Refs: T3C-NNN` then the `Co-Authored-By` line.
6. Subject: `refactor(web): save new cleaners through create_and_assign_cleaners` (Step 10, done in `a507bd3`)
   Files staged: `src/features/cleaners/api.ts`, `src/features/cleaners/pages/CleanerCreate.tsx`, `src/features/cleaners/pages/CleanerCreate.test.tsx`
   Footer: `Refs: T3C-NNN` then the `Co-Authored-By` line.
7. Subject: `docs(plans): record the create RPC in the Merge Cleaners plan`
   Files staged: `.claude/plans/T3C-NNN-Merge-Cleaners-Screens.md`
   Footer: `Refs: T3C-NNN` then the `Co-Authored-By` line.

8. Subject: `feat(db): add update_cleaner_and_companies for cleaner edits` (Step 11, done in `4c135ff`)
   Files staged: `supabase/migrations/0043_update_cleaner_and_companies.sql`, `supabase/tests/database/update_cleaner_and_companies.test.sql`, `src/types/database.types.ts`
   Footer: `Refs: T3C-NNN` then the `Co-Authored-By` line.
9. Subject: `test(db): keep past jobs when a cleaner's company link is removed` (Step 12, done in `51c939f`)
   Files staged: `supabase/tests/database/remove_cleaner_company_keeps_jobs.test.sql`
   Footer: `Refs: T3C-NNN` then the `Co-Authored-By` line.
10. Subject: `feat(web): edit a cleaner's companies on the Edit page` (Step 11, done in `8b57262`)
   Files staged: `src/features/cleaners/api.ts`, `src/features/cleaners/pages/CleanerEdit.tsx`, `src/features/cleaners/pages/CleanerEdit.test.tsx`
   Footer: `Refs: T3C-NNN` then the `Co-Authored-By` line.
11. Subject: `docs(plans): record the edit RPC and removal decision in the plan`
   Files staged: `.claude/plans/T3C-NNN-Merge-Cleaners-Screens.md`
   Footer: `Refs: T3C-NNN` then the `Co-Authored-By` line.

PR title: `refactor(web): merge Company cleaners into the Cleaners screen`
PR description export: `.claude/pr/T3C-NNN-Merge-Cleaners-Screens/` (`pr-description.md` plus `screenshots/` with one screenshot of the merged `/cleaners` list). Not committed unless asked.
