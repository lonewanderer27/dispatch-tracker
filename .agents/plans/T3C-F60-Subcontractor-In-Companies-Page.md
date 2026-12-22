# T3C-F60 Subcontractor column and expanded tree on the Companies page

> **Status: DRAFT (2026-12-07).**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## User story

As an admin, I want the Companies list to show a **Subcontractor** column (Yes / No). I also want each subcontractor shown nested under the company it works for, already expanded. That way I can see who works for whom at a glance, without opening each record.

| Story ID | Feature | Sub-Feature | Priority | Status | Pre-requisites | Story Points |
|---|---|---|---|---|---|---|
| T3C-F60 | Frontend | Subcontractor in Company page | High | Not Started | T3C-B59 merged (`companies.works_for_company_id`) | 3 |

## Acceptance criteria

1. The Companies list has a **Subcontractor** column that shows only `Yes` or `No`: `Yes` when `works_for_company_id` is not null, `No` when it is null.
2. Subcontractors appear as indented child rows under the company they work for, using the antd `Table` tree data (nested `children`).
3. **Parent rows are expanded by default.** This holds on first load, including when the data arrives after the page mounts, and after a sort change. The user can collapse and re-expand any parent. Collapsing one does not collapse the others.
4. A subcontractor does not also appear as a top-level row.
5. The Create and Edit forms have a **Works for company** field for Admin and Super Admin. It offers only companies that are not subcontractors, and never the company being edited. It can be cleared (the company is then not a subcontractor). A User cannot open these forms.
6. The list's sort stays in the URL ([0014](../../docs/architecture/0014-List-State-In-URL.md)).
7. Tests: vitest for the tree helper, the list page (column, nesting, expanded by default, collapse) and the two forms. No `.env.local` needed.

> **Change from the draft story:** the Yes/No **filter** and **search** are not in this plan. The Companies list has neither today, and with the whole list loaded (decision 1) the tree already shows who is a subcontractor. See the open question.

## Why

- T3C-B59 added `companies.works_for_company_id`. Nothing in the UI shows or sets it.
- A flat list hides the relationship. A tree with the Yes/No column answers "who works for whom" on one screen.

## Facts (verified 2026-12-07)

1. `src/features/companies/pages/CompanyList.tsx` is a Refine list: `useTable<Company>({ syncWithLocation: true, sorters: { initial: [{ field: 'name', order: 'asc' }] } })`, then `<Table {...tableProps} size="small" rowKey="id">` with two columns, Name (`CompanyTag`, sortable) and Actions (`EditButton`, `DeleteButton`). It has no search box and no filter.
2. `CompanyCreate.tsx` and `CompanyEdit.tsx` are Refine forms with a `Name` input and a `Color` (`ColorMotifSelect`) field. `routes.tsx` is unchanged by this plan.
3. `CompanyForms.test.tsx` mocks `@refinedev/antd` with only `useForm`, `Create` and `Edit`. Both forms will now call `useSelect`, so the mock must add it (step 6).
4. `CompanyList.test.tsx` mocks `@refinedev/antd` (`List`, `EditButton`, `DeleteButton`, `useTable`) and has one reload test.
5. Other lists load everything with `pagination: { mode: 'off' }` (for example `CleanerList.tsx`). Forms with a company picker use `useSelect<Company>({ resource: 'companies', optionLabel: 'name', optionValue: 'id' })` (for example `ClientCreate.tsx`).
6. `@refinedev/supabase` maps filter operators `null` to `is`, `ne` to `neq`. `src/types/db.ts` exports `Company = Tables<'companies'>`. After T3C-B59 its Row has `color_motif`, `gst_percent`, `id`, `invoice_email`, `name`, `works_for_company_id`.
7. `src/shared/url/listsSyncWithLocation.test.ts` fails a feature file that calls `useTable` without `syncWithLocation: true`.
8. antd 5 `Table` shows the expand arrow in the first column for a row whose `children` is a non-empty array. A row with `children` left `undefined` shows none. `expandable.expandedRowKeys` with `onExpand(expanded, record)` controls expansion.
9. Feature layout ([0008](../../docs/architecture/0008-Feature-Folders.md), [0013](../../docs/architecture/0013-Feature-Hooks-Utils-Folders.md)): pure helpers in `utils/` with a test, other components in `components/`, `pages/` only List, Create, Edit and Show.
10. After T3C-B59, `supabase/seeds/02_companies.sql` sets `works_for_company_id = 'b0000000-0000-0000-0000-000000000001'` (The Tidy Team) on the other three seeded companies; The Tidy Team's is `NULL`. After `pnpm db:reset` the list is therefore one top-level company with three subcontractors.

## Decisions already made (do not reopen)

1. **Load every company and build the tree in the browser** (`pagination: { mode: 'off' }`). The list is small. Server paging would split a parent from its children, and default-expanded rows would fetch every parent's children anyway.
2. **`buildCompanyTree`** (pure, in `utils/`) keeps the input order, so the server's name sort applies at every level. A company whose parent is not in the list becomes a top-level row. A row with no subcontractors gets `children: undefined`, not `[]`. A loop of companies (A for B, B for A) would be dropped from the tree; the form makes a loop impossible (decision 5), and the database does not forbid it (see B59's open question).
3. **Expansion is stored as the set of collapsed ids**, not the expanded ids. The expanded keys are every parent minus the collapsed ones. A parent that appears later (data loads after mount, a new subcontractor is added) is therefore expanded without an effect, and a collapse the user made survives a refetch or a sort change.
4. **The column is plain text** `Yes` or `No`, not sortable.
5. **Form field** `WorksForCompanyField` (new component, used by Create and Edit): an antd `Select` from `useSelect`, `pagination: { mode: 'off' }`, sorted by name, filtered to `works_for_company_id is null` (so subcontractors are not offered), and, on Edit, `id <> this company`. On Edit it also passes the saved parent as `defaultValue` so the current parent always shows its name. `allowClear`, placeholder `None (not a subcontractor)`. `normalize` turns a cleared value (`undefined`) into `null`, because Refine drops `undefined` and the column would otherwise not be cleared.
6. **A company with subcontractors can still be given a parent** (a chain of two levels). The tree helper is recursive, so this renders.
7. Deleting a company that has subcontractors fails in the database (B59, `23001`). Refine shows its error notification. No custom message in this plan.
8. No change to `routes.tsx`, `features.ts`, the permissions or the seeds. T3C-B59 already seeds Total Home Care, Maids in Pink and Diamond MIP as subcontractors of The Tidy Team (Fact 10), so the local list shows a tree from the start.

## Open question (does not block)

- A **Yes/No filter** and a **search box** on the Companies list (kept in the URL per 0014). Add them in a later ticket if the list grows. They need the filter to keep a parent visible when only its subcontractor matches.

## Out of scope

- Invoice logic, bulk reassign, drag and drop re-parenting.
- A depth or loop rule in the database.
- A friendlier message when deleting a company that has subcontractors.
- An e2e test (the lean suite stays at its target size, [0012](../../docs/architecture/0012-E2E-Test-Scope.md)).

## Steps

0. **Baseline.** `git status --short`. Expect only unrelated files. Confirm T3C-B59 is merged: `rtk proxy grep -c works_for_company_id src/types/database.types.ts`. Expect a number greater than 0. If `0`, **stop and report**. Then `rtk proxy grep -c works_for_company_id supabase/seeds/02_companies.sql`. Expect a number greater than 0 (the seed from B59). If `0`, **stop and report**.
1. **Tree helper** `src/features/companies/utils/companyTree.ts`, in full:
   ```ts
   import type { Company } from '@/types/db'

   /** A company with the companies that work for it. `children` is left out when there are none. */
   export type CompanyNode = Company & { children?: CompanyNode[] }

   /**
    * Nests each subcontractor under the company it works for. Keeps the input order at every level.
    * A company whose parent is not in `companies` stays at the top level.
    */
   export function buildCompanyTree(companies: Company[]): CompanyNode[] {
     const nodes = new Map<string, CompanyNode>(
       companies.map((company) => [company.id, { ...company }]),
     )
     const roots: CompanyNode[] = []
     for (const node of nodes.values()) {
       const parent = node.works_for_company_id ? nodes.get(node.works_for_company_id) : undefined
       if (parent) {
         parent.children ??= []
         parent.children.push(node)
       } else {
         roots.push(node)
       }
     }
     return roots
   }

   /** The id of every company that has subcontractors, at any depth. */
   export function parentIds(nodes: CompanyNode[]): string[] {
     return nodes.flatMap((node) =>
       node.children ? [node.id, ...parentIds(node.children)] : [],
     )
   }
   ```
2. **Tree helper test** `src/features/companies/utils/companyTree.test.ts`, in full:
   ```ts
   import { describe, expect, it } from 'vitest'
   import type { Company } from '@/types/db'
   import { buildCompanyTree, parentIds } from '@/features/companies/utils/companyTree'

   function company(id: string, worksFor: string | null = null): Company {
     return {
       id,
       name: `Company ${id}`,
       color_motif: 'default',
       invoice_email: null,
       gst_percent: null,
       works_for_company_id: worksFor,
     }
   }

   describe('buildCompanyTree', () => {
     it('returns an empty tree for no companies', () => {
       expect(buildCompanyTree([])).toEqual([])
     })

     it('keeps companies with no parent at the top level, in order', () => {
       const tree = buildCompanyTree([company('b'), company('a')])
       expect(tree.map((node) => node.id)).toEqual(['b', 'a'])
       expect(tree[0].children).toBeUndefined()
     })

     it('nests a subcontractor under its parent and not at the top level', () => {
       const tree = buildCompanyTree([company('s', 'p'), company('p'), company('x')])
       expect(tree.map((node) => node.id)).toEqual(['p', 'x'])
       expect(tree[0].children?.map((node) => node.id)).toEqual(['s'])
     })

     it('keeps the input order among subcontractors', () => {
       const tree = buildCompanyTree([company('p'), company('s2', 'p'), company('s1', 'p')])
       expect(tree[0].children?.map((node) => node.id)).toEqual(['s2', 's1'])
     })

     it('nests a chain of two levels', () => {
       const tree = buildCompanyTree([company('top'), company('mid', 'top'), company('low', 'mid')])
       expect(tree[0].children?.[0].children?.[0].id).toBe('low')
     })

     it('shows a company whose parent is not in the list at the top level', () => {
       const tree = buildCompanyTree([company('s', 'missing')])
       expect(tree.map((node) => node.id)).toEqual(['s'])
     })

     it('does not change the companies it is given', () => {
       const input = [company('p'), company('s', 'p')]
       buildCompanyTree(input)
       expect(input[0]).not.toHaveProperty('children')
     })
   })

   describe('parentIds', () => {
     it('lists every company that has subcontractors, at any depth', () => {
       const tree = buildCompanyTree([
         company('top'),
         company('mid', 'top'),
         company('low', 'mid'),
         company('solo'),
       ])
       expect(parentIds(tree)).toEqual(['top', 'mid'])
     })

     it('is empty when nobody works for anybody', () => {
       expect(parentIds(buildCompanyTree([company('a'), company('b')]))).toEqual([])
     })
   })
   ```
   **Gate:** `pnpm exec vitest run src/features/companies/utils`. **Expect:** 9 tests pass.
3. **The list page.** Replace `src/features/companies/pages/CompanyList.tsx` in full:
   ```tsx
   import { useMemo, useState } from 'react'
   import { DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
   import { Space, Table } from 'antd'
   import type { Company } from '@/types/db'
   import { CompanyTag } from '@/shared/company/CompanyTag'
   import {
     buildCompanyTree,
     parentIds,
     type CompanyNode,
   } from '@/features/companies/utils/companyTree'

   // Every company is loaded, and the subcontractors are nested under the company they work for.
   // Parents start expanded. Only the collapsed ones are remembered, so a parent that appears later
   // (data arriving, a new subcontractor) is expanded too, and a collapse survives a refetch.
   export function CompanyList() {
     const { tableProps } = useTable<Company>({
       syncWithLocation: true,
       pagination: { mode: 'off' },
       sorters: { initial: [{ field: 'name', order: 'asc' }] },
     })
     const tree = useMemo(() => buildCompanyTree(tableProps.dataSource ?? []), [tableProps.dataSource])
     const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
     const expandedRowKeys = parentIds(tree).filter((id) => !collapsed.has(id))

     const onExpand = (expanded: boolean, record: CompanyNode) => {
       setCollapsed((current) => {
         const next = new Set(current)
         if (expanded) next.delete(record.id)
         else next.add(record.id)
         return next
       })
     }

     return (
       <List>
         <Table<CompanyNode>
           {...tableProps}
           dataSource={tree}
           size="small"
           rowKey="id"
           expandable={{ expandedRowKeys, onExpand }}
         >
           <Table.Column<CompanyNode>
             dataIndex="name"
             title="Name"
             sorter
             render={(_, record) => <CompanyTag company={record} />}
           />
           <Table.Column<CompanyNode>
             key="subcontractor"
             title="Subcontractor"
             render={(_, record) => (record.works_for_company_id ? 'Yes' : 'No')}
           />
           <Table.Column<CompanyNode>
             title="Actions"
             render={(_, record) => (
               <Space>
                 <EditButton hideText size="small" recordItemId={record.id} />
                 <DeleteButton hideText size="small" recordItemId={record.id} />
               </Space>
             )}
           />
         </Table>
       </List>
     )
   }
   ```
   If `tsc` rejects `{...tableProps}` on `Table<CompanyNode>` (its props are typed for `Company`), **stop and report** the exact error rather than casting.
4. **The list page test.** Replace `src/features/companies/pages/CompanyList.test.tsx` in full:
   ```tsx
   import { render, screen, waitFor } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'
   import type { ReactNode } from 'react'
   import { beforeEach, describe, expect, it, vi } from 'vitest'
   import { CompanyList } from '@/features/companies/pages/CompanyList'
   import { renderTwiceAtUrl } from '@/test/renderAtUrl'
   import type { Company } from '@/types/db'

   const useTable = vi.fn()

   vi.mock('@refinedev/antd', () => ({
     List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
     EditButton: () => <button type="button">edit</button>,
     DeleteButton: () => <button type="button">delete</button>,
     useTable: (options: unknown) => useTable(options) as unknown,
   }))

   function company(id: string, name: string, worksFor: string | null = null): Company {
     return {
       id,
       name,
       color_motif: 'default',
       invoice_email: null,
       gst_percent: null,
       works_for_company_id: worksFor,
     }
   }

   const ROWS = [
     company('p', 'Parent Co'),
     company('s', 'Sub Co', 'p'),
     company('x', 'Solo Co'),
   ]

   function rowsAre(dataSource: Company[]) {
     useTable.mockReturnValue({ tableProps: { dataSource }, searchFormProps: {}, filters: [] })
   }

   beforeEach(() => {
     useTable.mockReset()
     rowsAre([])
   })

   describe('CompanyList after a reload', () => {
     it('shows the same page after a reload at the same URL', () => {
       useTable.mockClear()
       const { first, second } = renderTwiceAtUrl(<CompanyList />, '/companies?current=2')
       expect(second).toBe(first)
       const options = new Set(useTable.mock.calls.map((call) => JSON.stringify(call[0])))
       expect(options.size).toBe(1)
     })
   })

   describe('CompanyList subcontractors', () => {
     it('asks for every company, so a parent and its subcontractors are on one page', () => {
       render(<CompanyList />)
       expect(useTable).toHaveBeenCalledWith(
         expect.objectContaining({ pagination: { mode: 'off' }, syncWithLocation: true }),
       )
     })

     it('shows Yes for a subcontractor and No for the others', () => {
       rowsAre(ROWS)
       render(<CompanyList />)
       expect(screen.getByRole('columnheader', { name: 'Subcontractor' })).toBeInTheDocument()
       expect(screen.getAllByText('Yes')).toHaveLength(1)
       expect(screen.getAllByText('No')).toHaveLength(2)
     })

     it('shows a subcontractor under its parent, expanded, and not twice', () => {
       rowsAre(ROWS)
       render(<CompanyList />)
       expect(screen.getAllByText('Sub Co')).toHaveLength(1)
       const rows = screen.getAllByRole('row').map((row) => row.textContent)
       expect(rows.findIndex((text) => text?.includes('Sub Co'))).toBe(
         rows.findIndex((text) => text?.includes('Parent Co')) + 1,
       )
     })

     it('expands a parent whose subcontractors arrive after the page opened', () => {
       const view = render(<CompanyList />)
       expect(screen.queryByText('Sub Co')).not.toBeInTheDocument()
       rowsAre(ROWS)
       view.rerender(<CompanyList />)
       expect(screen.getByText('Sub Co')).toBeInTheDocument()
     })

     it('collapses and expands a parent when asked, and keeps the choice on a refetch', async () => {
       rowsAre(ROWS)
       const view = render(<CompanyList />)
       await userEvent.click(screen.getByRole('button', { name: 'Collapse row' }))
       await waitFor(() => {
         expect(screen.queryByText('Sub Co')).not.toBeInTheDocument()
       })

       rowsAre([...ROWS])
       view.rerender(<CompanyList />)
       expect(screen.queryByText('Sub Co')).not.toBeInTheDocument()

       await userEvent.click(screen.getByRole('button', { name: 'Expand row' }))
       expect(screen.getByText('Sub Co')).toBeInTheDocument()
     })
   })
   ```
   **Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/companies/pages/CompanyList.test.tsx`. **Expect:** 6 tests pass. If the `Collapse row` / `Expand row` button names differ in the installed antd, **stop and report** the actual names.
5. **Form field** `src/features/companies/components/WorksForCompanyField.tsx`, in full:
   ```tsx
   import { useSelect } from '@refinedev/antd'
   import type { CrudFilters } from '@refinedev/core'
   import { Form, Select } from 'antd'
   import type { Company } from '@/types/db'

   interface Props {
     /** The company being edited. It is never offered as its own parent. */
     excludeId?: string
     /** The parent as saved, so its name shows even if it is not in the offered list. */
     savedParentId?: string | null
   }

   // Which company this one works for. Only companies that are not subcontractors themselves are
   // offered, so no loop can be made from the form. Clearing it makes the company a direct one.
   export function WorksForCompanyField({ excludeId, savedParentId }: Props) {
     const filters: CrudFilters = [{ field: 'works_for_company_id', operator: 'null', value: null }]
     if (excludeId) filters.push({ field: 'id', operator: 'ne', value: excludeId })

     const { selectProps } = useSelect<Company>({
       resource: 'companies',
       optionLabel: 'name',
       optionValue: 'id',
       pagination: { mode: 'off' },
       sorters: [{ field: 'name', order: 'asc' }],
       filters,
       defaultValue: savedParentId ?? undefined,
     })

     return (
       <Form.Item
         label="Works for company"
         name="works_for_company_id"
         // A cleared Select gives undefined, and Refine drops undefined, so the column would stay set.
         normalize={(value: string | undefined) => value ?? null}
       >
         <Select {...selectProps} allowClear placeholder="None (not a subcontractor)" />
       </Form.Item>
     )
   }
   ```
6. **Forms.**
   - `CompanyCreate.tsx`: add the import `import { WorksForCompanyField } from '@/features/companies/components/WorksForCompanyField'` after the `DEFAULT_COLOR_MOTIF` import. Then find/replace:
     - find:
       ```
             <ColorMotifSelect />
           </Form.Item>
         </Form>
       ```
       replace:
       ```
             <ColorMotifSelect />
           </Form.Item>
           <WorksForCompanyField />
         </Form>
       ```
   - `CompanyEdit.tsx`: add the same import after the `ColorMotifSelect` import. Find/replace:
     - find `const { formProps, saveButtonProps, query } = useForm<` replace `const { formProps, saveButtonProps, query, id } = useForm<`
     - find:
       ```
             <ColorMotifSelect />
           </Form.Item>
         </Form>
       ```
       replace:
       ```
             <ColorMotifSelect />
           </Form.Item>
           <WorksForCompanyField
             excludeId={id === undefined ? undefined : String(id)}
             savedParentId={query?.data?.data.works_for_company_id}
           />
         </Form>
       ```
   - `CompanyForms.test.tsx`:
     - In the `vi.mock('@refinedev/antd', ...)` factory, add before `function Page`:
       ```tsx
         function useSelect() {
           return {
             selectProps: {
               options: [
                 { label: 'Parent Co', value: 'p1' },
                 { label: 'Other Co', value: 'p2' },
               ],
             },
           }
         }
       ```
       change `query: { isLoading: false },` to `query: { isLoading: false }, id: 'c1',` and change `return { useForm, Create: Page, Edit: Page }` to `return { useForm, useSelect, Create: Page, Edit: Page }`.
     - Append to the `describe('CompanyCreate', ...)` block, before its closing `})`:
       ```tsx
         it('sends the company it works for', async () => {
           loaded.values = {}
           render(<CompanyCreate />)
           await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Sub Co')
           await userEvent.click(screen.getByRole('combobox', { name: 'Works for company' }))
           await userEvent.click(within(dropdown()).getByText('Parent Co'))
           await userEvent.click(screen.getByRole('button', { name: 'Save' }))
           await waitFor(() => {
             expect(onFinish).toHaveBeenCalledWith({
               name: 'Sub Co',
               color_motif: 'default',
               works_for_company_id: 'p1',
             })
           })
         })
       ```
     - Append to the `describe('CompanyEdit', ...)` block, before its closing `})`:
       ```tsx
         it('shows the company it works for and clears it with null', async () => {
           loaded.values = { name: 'Sub Co', color_motif: 'red', works_for_company_id: 'p1' }
           render(<CompanyEdit />)
           expect(screen.getByText('Parent Co')).toBeInTheDocument()
           const clear = document.querySelector('.ant-select-clear')
           if (!clear) throw new Error('the clear button is missing')
           fireEvent.mouseDown(clear)
           await userEvent.click(screen.getByRole('button', { name: 'Save' }))
           await waitFor(() => {
             expect(onFinish).toHaveBeenLastCalledWith({
               name: 'Sub Co',
               color_motif: 'red',
               works_for_company_id: null,
             })
           })
         })
       ```
       and add `fireEvent` to the first import (`import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'`).
   - A test in `CompanyForms.test.tsx` for the filters passed to `useSelect` is deliberately left out: the manual check (step 8) proves them against the real database.
   **Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/companies`. **Expect:** all tests in the folder pass (9 tree, 6 list, 5 form). If an existing form test now fails, **stop and report**.
7. **Full gate.** `pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`. **Expect:** no lint or type errors (the one existing warning in `CleaningJobFilterBar.tsx` is fine), Prettier clean on the files you touched, all tests pass including `listsSyncWithLocation.test.ts`. If `format:check` names an untouched file, ignore it and run Prettier only on your files.
8. **Manual check** (`pnpm db:reset && pnpm dev`, sign in as Admin).
   1. Open Companies. Expect one top-level row, The Tidy Team (`No`), expanded, with Diamond MIP, Maids in Pink and Total Home Care indented beneath it, each `Yes`. None of the three is also a top-level row.
   2. Create "Sparkle Sub" with **Works for company** = The Tidy Team. Expect it indented beneath The Tidy Team with `Yes`, as a fourth subcontractor, and not as a top-level row.
   3. The picker on Create offers only The Tidy Team (the other seeded companies are subcontractors, so they are not offered), and not "Sparkle Sub". Edit "Sparkle Sub": the picker shows "The Tidy Team" and does not offer "Sparkle Sub".
   4. Edit "Sparkle Sub", clear the field, save. Expect it back at the top level with `No`.
   5. Re-link it, then collapse The Tidy Team, then click the Name header to sort. Expect the row stays collapsed and the URL keeps the sort. Reload: expect the list back with parents expanded.
   6. Try to delete The Tidy Team (it has subcontractors). Expect an error notification and the company still listed.
   7. Sign in as User: the list shows the tree, and the Create and Edit buttons stay hidden or refused as before.
   Delete "Sparkle Sub" afterwards (or run `pnpm db:reset`).
9. **Docs.** No `AGENTS.md` change (no convention, command or layout changed) and no `docs/architecture` file (not a major architectural change).

## Rollback

Delete `utils/companyTree.ts` and its test, delete `components/WorksForCompanyField.tsx`, revert the edits to `CompanyList.tsx`, `CompanyList.test.tsx`, `CompanyCreate.tsx`, `CompanyEdit.tsx` and `CompanyForms.test.tsx` (`git checkout` of those files). No database change. Links already saved stay in `companies.works_for_company_id`.

## Conventional commits

Branch: `feat/T3C-F60-Subcontractor-In-Companies-Page` from `main` (after T3C-B59 is merged).

1. `feat(web): nest subcontractors under their company in the list` (`companyTree.ts`, `CompanyList.tsx`, and the tests `companyTree.test.ts` and `CompanyList.test.tsx`). Code and tests share one commit: the old `CompanyList.test.tsx` no longer matches the page. Footer `Refs: T3C-F60`.
2. `feat(web): choose the company a subcontractor works for` (`WorksForCompanyField.tsx`, `CompanyCreate.tsx`, `CompanyEdit.tsx`, `CompanyForms.test.tsx`). Same reason for one commit: the form tests need the new mock. Footer `Refs: T3C-F60`.
3. `docs(plans): add the subcontractor on the companies page plan` (this file). Footer `Refs: T3C-F60`.

Each commit also ends with the `Co-Authored-By` line.

PR title: `feat(web): show subcontractors as a tree on the Companies page`
