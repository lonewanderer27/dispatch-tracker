# T3C-F62 Sub-contractors picker on the Edit Company page

> **Status: DRAFT (2026-12-07).**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## User story

As operations, I want to open a company's Edit page and pick the companies that work under it, so I can set up a whole group in one place instead of editing each subcontractor separately.

| Story ID | Feature | Sub-Feature | Priority | Status | Pre-requisites | Story Points |
|---|---|---|---|---|---|---|
| T3C-F62 | Frontend | Edit Company subcontractors | High | Not Started | T3C-B61 (the RPC) and T3C-F60 (the Companies page and `WorksForCompanyField`) merged | 5 |

## Acceptance criteria

1. The Edit Company page has a multi-select field labelled **Sub-contractors**. The company's current subcontractors show as selected tags.
2. The options are companies that are not this company, do not work for a different company, and have no subcontractors of their own. This company's current subcontractors are always options, shown selected.
3. If this company works for another company, the field is disabled, with the help text "This company works for another company, so it cannot have subcontractors."
4. The mirror rule: if the **Sub-contractors** field has any selection, the **Works for company** field (T3C-F60) is disabled, with the help text "This company has subcontractors, so it cannot work for another company." Clearing one enables the other.
5. Saving updates the company's own fields, then calls `assign_subcontractor_company` with this company's id and the full list of selected ids. An empty selection unlinks all of them. The RPC is skipped when the list is unchanged or the field is disabled.
6. If saving the company's own fields fails, Refine shows its error, the RPC is not called, and the user stays on the page. If the RPC fails, the page shows "The company was saved, but its subcontractors were not: <database message>" with `message.error`, keeps the selection and stays on the page.
7. After a successful save, the Companies lists and this form reload, and the user returns to the Companies list. The T3C-F60 tree shows the change.
8. The field is not on the Create Company page.
9. Tests: an API test for the RPC call, a util test for the option rules, and an Edit page test (steps 1 to 4 and 7).

## Why

- T3C-B61 adds one call that sets a company's whole group of subcontractors. Nothing in the UI uses it.
- T3C-F60 only sets the link from the child's side. Operations also think from the parent's side.

## Facts (verified 2026-12-07)

1. After T3C-F60, `src/features/companies/pages/CompanyEdit.tsx` is: `useForm<Company, HttpError, TablesUpdate<'companies'>>({ action: 'edit' })` returning `{ formProps, saveButtonProps, query, id }`, then `<Edit saveButtonProps isLoading><Form {...formProps} layout="vertical">` with a Name `Input`, a Color `ColorMotifSelect` and `<WorksForCompanyField excludeId={id === undefined ? undefined : String(id)} savedParentId={query?.data?.data.works_for_company_id} />`.
2. After T3C-F60, `src/features/companies/components/WorksForCompanyField.tsx` takes `{ excludeId?, savedParentId? }`, calls `useSelect`, and renders `Form.Item label="Works for company" name="works_for_company_id"` around an antd `Select` with `allowClear` and `normalize` (`undefined` becomes `null`).
3. After T3C-F60, `CompanyForms.test.tsx` holds the Create tests and an Edit test ("shows the company it works for and clears it with null") plus the original Edit test. Its `@refinedev/antd` mock has `useForm`, `useSelect`, `Create` and `Edit`.
4. After T3C-B61, `src/types/database.types.ts` has `Functions.assign_subcontractor_company` with arguments `p_parent_company_id` and `p_child_company_ids`. After T3C-B59, `Company` has `works_for_company_id`.
5. `src/features/clients/pages/ClientEdit.tsx` is the pattern for a page that saves through its own call: its own `onFinish` on the `<Form>`, a `saving` flag, `message.success` / `message.error` from antd, `useInvalidate`, `useNavigate`, filling a field once its data has loaded through a `useRef` flag and `form.setFieldValue`, and `saveButtonProps={{ ...saveButtonProps, loading: saving, disabled: !loaded }}`. Its API call is `src/features/clients/api/saveClient.ts` (client first argument, throws `new Error(error.message)`), with `saveClient.test.ts`.
6. `src/features/cleaners/pages/CleanerList.tsx` loads all rows with `useList<Company>({ resource: 'companies', pagination: { mode: 'off' }, sorters: [...] })` and reads `const { result } = useList(...)`, then `result.data`.
7. AGENTS.md: a test that imports a page reaching the Supabase client must mock `@/shared/supabase`. Check with `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`.

## Decisions already made (do not reopen)

1. **Own fields first, then the RPC**, from one custom `onFinish` on the Form. The company's fields go through Refine's `useUpdate` (`mutateAsync`, `successNotification: false`, so the page owns the success message). The RPC runs only if that succeeds. Two calls, not one combined RPC: a failure of the second leaves the first saved, and AC 6 says so.
2. **All companies are loaded once** (`useList`, `pagination: { mode: 'off' }`). A pure util works out the options and the saved ids from that list, so the page needs no extra query.
3. **Form value** `subcontractor_ids: string[]`. It is not a column, so `onFinish` removes it before `useUpdate`. It is filled once, when the list has loaded; Save stays disabled until then (as `ClientEdit` does), so a save can never send an empty list by mistake.
4. **The RPC is skipped** when the field is disabled (the company works for another) or the list equals the saved list (order ignored).
5. **Mutual disabling** (AC 3, 4) is live, from `Form.useWatch`, so the user never builds a state the RPC would refuse. `WorksForCompanyField` gets one new optional prop, `disabledReason`: when set, the Select is disabled and the text is shown under it.
6. **Label** is `Sub-contractors`, as in the story. Select mode `multiple`, `allowClear`, search by label, placeholder `No subcontractors`.
7. After success: `invalidate({ resource: 'companies', invalidates: ['all'] })`, `message.success('Company saved')`, `navigate('/companies')`.
8. **Edit tests move.** `CompanyEdit` now needs `@refinedev/core`, `react-router` and the Supabase client mocked, which would not fit the existing `CompanyForms.test.tsx` mock. The Edit tests go to a new `CompanyEdit.test.tsx`; `CompanyForms.test.tsx` keeps only Create.
9. No change to `routes.tsx`, `features.ts`, permissions or seeds.

## Out of scope

- Drag and drop, bulk edit from the list, an e2e test.
- One combined save call for the company's fields and its subcontractors.
- The Create Company page.
- Changing `useForm`'s own update to the RPC.

## Steps

0. **Baseline.** `git status --short`. Expect only unrelated files. Then:
   - `rtk proxy grep -c assign_subcontractor_company src/types/database.types.ts`. Expect a number greater than 0. If `0`, **stop and report** (T3C-B61 is not in).
   - `ls src/features/companies/components/WorksForCompanyField.tsx`. Expect the file (T3C-F60 is in). If missing, **stop and report**.
1. **API** `src/features/companies/api/assignSubcontractorCompany.ts`, in full:
   ```ts
   import type { AppSupabaseClient } from '@/shared/supabase'

   export interface AssignSubcontractorCompanyInput {
     parentCompanyId: string
     /** The full set of companies that work for the parent. An empty list unlinks every one. */
     childCompanyIds: string[]
   }

   /**
    * Calls assign_subcontractor_company. Throws the database message when the user may not change
    * companies, a company is gone, or a rule is broken (a company that already works for another
    * company, or a subcontractor with subcontractors).
    */
   export async function assignSubcontractorCompany(
     client: AppSupabaseClient,
     { parentCompanyId, childCompanyIds }: AssignSubcontractorCompanyInput,
   ): Promise<void> {
     const { error } = await client.rpc('assign_subcontractor_company', {
       p_parent_company_id: parentCompanyId,
       p_child_company_ids: childCompanyIds,
     })
     if (error) throw new Error(error.message)
   }
   ```
   and `src/features/companies/api/assignSubcontractorCompany.test.ts`, in full:
   ```ts
   import { describe, expect, it, vi } from 'vitest'
   import type { AppSupabaseClient } from '@/shared/supabase'
   import { assignSubcontractorCompany } from '@/features/companies/api/assignSubcontractorCompany'

   const input = { parentCompanyId: 'p1', childCompanyIds: ['c1', 'c2'] }

   describe('assignSubcontractorCompany', () => {
     it('calls the function with the parent and the full list', async () => {
       const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
       await assignSubcontractorCompany(client as unknown as AppSupabaseClient, input)
       expect(client.rpc).toHaveBeenCalledWith('assign_subcontractor_company', {
         p_parent_company_id: 'p1',
         p_child_company_ids: ['c1', 'c2'],
       })
     })

     it('sends an empty list to unlink every subcontractor', async () => {
       const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
       await assignSubcontractorCompany(client as unknown as AppSupabaseClient, {
         parentCompanyId: 'p1',
         childCompanyIds: [],
       })
       expect(client.rpc).toHaveBeenCalledWith('assign_subcontractor_company', {
         p_parent_company_id: 'p1',
         p_child_company_ids: [],
       })
     })

     it('throws the database message when the change is refused', async () => {
       const client = {
         rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'no permission' } }),
       }
       await expect(
         assignSubcontractorCompany(client as unknown as AppSupabaseClient, input),
       ).rejects.toThrow('no permission')
     })
   })
   ```
   **Gate:** `pnpm exec vitest run src/features/companies/api`. **Expect:** 3 tests pass. If `tsc` rejects the `rpc` argument names, **stop and report** (the generated names differ).
2. **Option rules** `src/features/companies/utils/subcontractorOptions.ts`, in full:
   ```ts
   import type { Company } from '@/types/db'

   /**
    * The companies that can be picked as subcontractors of `companyId`: not the company itself, not a
    * company that works for a different company, and not a company that has subcontractors of its own.
    * Its current subcontractors are included.
    */
   export function subcontractorOptions(companies: Company[], companyId: string): Company[] {
     const parents = new Set(
       companies.flatMap((company) =>
         company.works_for_company_id ? [company.works_for_company_id] : [],
       ),
     )
     return companies.filter(
       (company) =>
         company.id !== companyId &&
         (company.works_for_company_id === null || company.works_for_company_id === companyId) &&
         !parents.has(company.id),
     )
   }

   /** The ids of the companies that work for `companyId`, in the order of `companies`. */
   export function subcontractorIds(companies: Company[], companyId: string): string[] {
     return companies
       .filter((company) => company.works_for_company_id === companyId)
       .map((company) => company.id)
   }

   /** True when both lists hold the same ids, in any order. */
   export function sameIds(a: string[], b: string[]): boolean {
     return a.length === b.length && [...a].sort().join() === [...b].sort().join()
   }
   ```
   and `src/features/companies/utils/subcontractorOptions.test.ts`, in full:
   ```ts
   import { describe, expect, it } from 'vitest'
   import type { Company } from '@/types/db'
   import {
     sameIds,
     subcontractorIds,
     subcontractorOptions,
   } from '@/features/companies/utils/subcontractorOptions'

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

   // me: the company being edited. mine: already works for me. free: works for nobody.
   // boss: has a subcontractor (taken). taken: works for boss.
   const ALL = [
     company('me'),
     company('mine', 'me'),
     company('free'),
     company('boss'),
     company('taken', 'boss'),
   ]

   describe('subcontractorOptions', () => {
     it('offers a free company and a current subcontractor', () => {
       expect(subcontractorOptions(ALL, 'me').map((c) => c.id)).toEqual(['mine', 'free'])
     })

     it('never offers the company itself', () => {
       expect(subcontractorOptions(ALL, 'me').map((c) => c.id)).not.toContain('me')
     })

     it('does not offer a company that works for a different company', () => {
       expect(subcontractorOptions(ALL, 'me').map((c) => c.id)).not.toContain('taken')
     })

     it('does not offer a company that has subcontractors of its own', () => {
       expect(subcontractorOptions(ALL, 'me').map((c) => c.id)).not.toContain('boss')
     })
   })

   describe('subcontractorIds', () => {
     it('lists the companies that work for the company', () => {
       expect(subcontractorIds(ALL, 'me')).toEqual(['mine'])
       expect(subcontractorIds(ALL, 'free')).toEqual([])
     })
   })

   describe('sameIds', () => {
     it('ignores order', () => {
       expect(sameIds(['a', 'b'], ['b', 'a'])).toBe(true)
     })

     it('tells different lists apart', () => {
       expect(sameIds(['a'], ['a', 'b'])).toBe(false)
       expect(sameIds(['a', 'b'], ['a', 'c'])).toBe(false)
       expect(sameIds([], [])).toBe(true)
     })
   })
   ```
   **Gate:** `pnpm exec vitest run src/features/companies/utils/subcontractorOptions.test.ts`. **Expect:** 7 tests pass.
3. **Field component** `src/features/companies/components/SubcontractorsField.tsx`, in full:
   ```tsx
   import { Form, Select } from 'antd'

   interface Props {
     options: { label: string; value: string }[]
     /** True when the company works for another company, so it cannot have subcontractors. */
     disabled: boolean
   }

   // The companies that work for the one being edited. The form value is a list of company ids.
   export function SubcontractorsField({ options, disabled }: Props) {
     return (
       <Form.Item
         label="Sub-contractors"
         name="subcontractor_ids"
         extra={
           disabled
             ? 'This company works for another company, so it cannot have subcontractors.'
             : undefined
         }
       >
         <Select
           mode="multiple"
           allowClear
           disabled={disabled}
           options={options}
           optionFilterProp="label"
           placeholder="No subcontractors"
         />
       </Form.Item>
     )
   }
   ```
4. **`WorksForCompanyField`** (from T3C-F60). Three find/replace edits in `src/features/companies/components/WorksForCompanyField.tsx`:
   - find:
     ```
         /** The parent as saved, so its name shows even if it is not in the offered list. */
         savedParentId?: string | null
       }
     ```
     replace:
     ```
         /** The parent as saved, so its name shows even if it is not in the offered list. */
         savedParentId?: string | null
         /** When set, the field is disabled and this text says why. */
         disabledReason?: string
       }
     ```
   - find `export function WorksForCompanyField({ excludeId, savedParentId }: Props) {` replace `export function WorksForCompanyField({ excludeId, savedParentId, disabledReason }: Props) {`
   - find:
     ```
           name="works_for_company_id"
     ```
     replace:
     ```
           name="works_for_company_id"
           extra={disabledReason}
     ```
   - find `<Select {...selectProps} allowClear placeholder="None (not a subcontractor)" />` replace `<Select\n          {...selectProps}\n          allowClear\n          disabled={disabledReason !== undefined}\n          placeholder="None (not a subcontractor)"\n        />`
   If any find string does not match (T3C-F60 was written differently), **stop and report**.
5. **The page.** Replace `src/features/companies/pages/CompanyEdit.tsx` in full:
   ```tsx
   import { useEffect, useMemo, useRef, useState } from 'react'
   import type { HttpError } from '@refinedev/core'
   import { useInvalidate, useList, useUpdate } from '@refinedev/core'
   import { Edit, useForm } from '@refinedev/antd'
   import { Form, Input, message } from 'antd'
   import { useNavigate } from 'react-router'
   import type { Company, TablesUpdate } from '@/types/db'
   import { assignSubcontractorCompany } from '@/features/companies/api/assignSubcontractorCompany'
   import { SubcontractorsField } from '@/features/companies/components/SubcontractorsField'
   import { WorksForCompanyField } from '@/features/companies/components/WorksForCompanyField'
   import {
     sameIds,
     subcontractorIds,
     subcontractorOptions,
   } from '@/features/companies/utils/subcontractorOptions'
   import { ColorMotifSelect } from '@/shared/color-motif/ColorMotifSelect'
   import { supabase } from '@/shared/supabase'

   /** The form values: the company's columns plus the chosen subcontractors (not a column). */
   interface FormValues extends TablesUpdate<'companies'> {
     subcontractor_ids?: string[]
   }

   export function CompanyEdit() {
     const navigate = useNavigate()
     const invalidate = useInvalidate()
     const { mutateAsync: updateCompany } = useUpdate()
     const [saving, setSaving] = useState(false)
     const { formProps, saveButtonProps, query, id, form } = useForm<
       Company,
       HttpError,
       FormValues
     >({ action: 'edit' })
     const isLoading = query?.isLoading ?? false
     const companyId = id === undefined ? undefined : String(id)

     // Every company, once. The options and the saved subcontractors are worked out from this list.
     const { result, query: listQuery } = useList<Company>({
       resource: 'companies',
       pagination: { mode: 'off' },
       sorters: [{ field: 'name', order: 'asc' }],
     })
     const companies = result.data
     const listLoaded = listQuery.isSuccess
     const savedIds = useMemo(
       () => (companyId ? subcontractorIds(companies, companyId) : []),
       [companies, companyId],
     )
     const options = useMemo(
       () =>
         (companyId ? subcontractorOptions(companies, companyId) : []).map((company) => ({
           label: company.name,
           value: company.id,
         })),
       [companies, companyId],
     )

     // The saved subcontractors, filled into the form once, when the list has loaded. Save waits for
     // that: a save before then would send an empty list and unlink them all.
     const filled = useRef(false)
     useEffect(() => {
       if (!listLoaded || filled.current) return
       filled.current = true
       form.setFieldValue('subcontractor_ids', savedIds)
     }, [listLoaded, savedIds, form])

     // A company with subcontractors cannot work for another, and the other way round.
     const worksFor = Form.useWatch('works_for_company_id', form)
     const chosen = Form.useWatch('subcontractor_ids', form)
     const hasSubcontractors = (chosen?.length ?? 0) > 0

     // The company's own fields are saved first, then its subcontractors by assign_subcontractor_company.
     async function onFinish({ subcontractor_ids, ...fields }: FormValues) {
       if (companyId === undefined) return
       setSaving(true)
       try {
         try {
           await updateCompany({
             resource: 'companies',
             id: companyId,
             values: fields,
             successNotification: false,
           })
         } catch {
           return // Refine has shown the error. The subcontractors are not touched.
         }

         const ids = subcontractor_ids ?? []
         if (!fields.works_for_company_id && !sameIds(ids, savedIds)) {
           try {
             await assignSubcontractorCompany(supabase, {
               parentCompanyId: companyId,
               childCompanyIds: ids,
             })
           } catch (err) {
             const reason = err instanceof Error ? err.message : 'Save failed'
             void message.error(
               `The company was saved, but its subcontractors were not: ${reason}`,
             )
             return
           }
         }

         await invalidate({ resource: 'companies', invalidates: ['all'] })
         void message.success('Company saved')
         void navigate('/companies')
       } finally {
         setSaving(false)
       }
     }

     return (
       <Edit
         saveButtonProps={{ ...saveButtonProps, loading: saving, disabled: !listLoaded }}
         isLoading={isLoading}
       >
         <Form
           {...formProps}
           layout="vertical"
           onFinish={(values: FormValues) => void onFinish(values)}
         >
           <Form.Item
             label="Name"
             name="name"
             rules={[
               { required: true, whitespace: true, message: 'Name is required' },
               { max: 200, message: 'Keep it under 200 characters' },
             ]}
           >
             <Input />
           </Form.Item>
           <Form.Item
             label="Color"
             name="color_motif"
             rules={[{ required: true, message: 'Color is required' }]}
           >
             <ColorMotifSelect />
           </Form.Item>
           <WorksForCompanyField
             excludeId={companyId}
             savedParentId={query?.data?.data.works_for_company_id}
             disabledReason={
               hasSubcontractors
                 ? 'This company has subcontractors, so it cannot work for another company.'
                 : undefined
             }
           />
           <SubcontractorsField options={options} disabled={Boolean(worksFor)} />
         </Form>
       </Edit>
     )
   }
   ```
   If `tsc` rejects a `useList` or `useUpdate` shape (for example `result.data` or `listQuery.isSuccess`), **stop and report** the exact error.
6. **Tests.**
   - In `src/features/companies/pages/CompanyForms.test.tsx`: delete the whole `describe('CompanyEdit', ...)` block (both Edit tests, the original and the T3C-F60 one), delete the line `import { CompanyEdit } from '@/features/companies/pages/CompanyEdit'`, and remove `fireEvent` from the first import if nothing else uses it. In the `@refinedev/antd` mock, remove `Edit: Page` from the returned object (`return { useForm, useSelect, Create: Page }`).
   - New `src/features/companies/pages/CompanyEdit.test.tsx`, in full:
     ```tsx
     import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
     import userEvent from '@testing-library/user-event'
     import { Form } from 'antd'
     import type { ReactNode } from 'react'
     import { beforeEach, describe, expect, it, vi } from 'vitest'
     import { CompanyEdit } from '@/features/companies/pages/CompanyEdit'
     import type { Company } from '@/types/db'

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

     // The company being edited is c1. Linked Co works for it. Free Co works for nobody. Boss Co has a
     // subcontractor (Taken Co), so neither can be picked.
     const TREE = [
       company('c1', 'Edited Co'),
       company('b', 'Linked Co', 'c1'),
       company('a', 'Free Co'),
       company('z', 'Boss Co'),
       company('w', 'Taken Co', 'z'),
     ]

     const state = vi.hoisted(() => ({
       values: {} as Record<string, unknown>,
       companies: [] as Company[],
     }))
     const mocks = vi.hoisted(() => ({
       update: vi.fn(),
       invalidate: vi.fn(),
       navigate: vi.fn(),
       assign: vi.fn(),
       messageError: vi.fn(),
       messageSuccess: vi.fn(),
     }))

     // Refine's useForm, reduced to a real antd form. The page supplies its own onFinish.
     vi.mock('@refinedev/antd', () => {
       function useForm() {
         const [form] = Form.useForm()
         return {
           form,
           formProps: { form, initialValues: state.values },
           saveButtonProps: {
             onClick: () => {
               form.submit()
             },
           },
           query: { isLoading: false, data: { data: state.values } },
           id: 'c1',
         }
       }
       function useSelect() {
         return { selectProps: { options: [{ label: 'Parent Co', value: 'p1' }] } }
       }
       function Edit({
         children,
         saveButtonProps,
       }: {
         children: ReactNode
         saveButtonProps: object
       }) {
         return (
           <div>
             {children}
             <button type="button" {...saveButtonProps}>
               Save
             </button>
           </div>
         )
       }
       return { useForm, useSelect, Edit }
     })
     vi.mock('@refinedev/core', () => ({
       useList: () => ({ result: { data: state.companies }, query: { isSuccess: true } }),
       useUpdate: () => ({ mutateAsync: mocks.update }),
       useInvalidate: () => mocks.invalidate,
     }))
     vi.mock('react-router', () => ({ useNavigate: () => mocks.navigate }))
     vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
     vi.mock('@/features/companies/api/assignSubcontractorCompany', () => ({
       assignSubcontractorCompany: mocks.assign,
     }))
     vi.mock('antd', async (importOriginal) => {
       const actual = await importOriginal<typeof import('antd')>()
       return { ...actual, message: { error: mocks.messageError, success: mocks.messageSuccess } }
     })

     function dropdown() {
       const element = document.querySelector<HTMLElement>(
         '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
       )
       if (!element) throw new Error('the dropdown is not open')
       return element
     }

     async function save() {
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))
     }

     beforeEach(() => {
       vi.clearAllMocks()
       mocks.update.mockResolvedValue({})
       mocks.assign.mockResolvedValue(undefined)
       mocks.invalidate.mockResolvedValue(undefined)
       state.companies = TREE
       state.values = { name: 'Edited Co', color_motif: 'red' }
     })

     describe('CompanyEdit subcontractors', () => {
       it('shows the saved subcontractors as tags', () => {
         render(<CompanyEdit />)
         expect(screen.getByText('Linked Co')).toBeInTheDocument()
       })

       it('offers only companies that can work under it', async () => {
         render(<CompanyEdit />)
         await userEvent.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
         const list = within(dropdown())
         expect(list.getByText('Free Co')).toBeInTheDocument()
         expect(list.getByText('Linked Co')).toBeInTheDocument()
         expect(list.queryByText('Edited Co')).not.toBeInTheDocument()
         expect(list.queryByText('Boss Co')).not.toBeInTheDocument()
         expect(list.queryByText('Taken Co')).not.toBeInTheDocument()
       })

       it('saves the company fields and leaves the subcontractors alone when the list is unchanged', async () => {
         render(<CompanyEdit />)
         await save()
         await waitFor(() => {
           expect(mocks.update).toHaveBeenCalledWith({
             resource: 'companies',
             id: 'c1',
             values: { name: 'Edited Co', color_motif: 'red' },
             successNotification: false,
           })
         })
         expect(mocks.assign).not.toHaveBeenCalled()
         await waitFor(() => {
           expect(mocks.navigate).toHaveBeenCalledWith('/companies')
         })
       })

       it('sends the full list when a subcontractor is added', async () => {
         render(<CompanyEdit />)
         await userEvent.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
         await userEvent.click(within(dropdown()).getByText('Free Co'))
         await save()
         await waitFor(() => {
           expect(mocks.assign).toHaveBeenCalledWith(
             { tag: 'client' },
             { parentCompanyId: 'c1', childCompanyIds: ['b', 'a'] },
           )
         })
         expect(mocks.update.mock.invocationCallOrder[0]).toBeLessThan(
           mocks.assign.mock.invocationCallOrder[0],
         )
         await waitFor(() => {
           expect(mocks.invalidate).toHaveBeenCalledWith({
             resource: 'companies',
             invalidates: ['all'],
           })
           expect(mocks.navigate).toHaveBeenCalledWith('/companies')
         })
       })

       it('sends an empty list when every subcontractor is removed', async () => {
         render(<CompanyEdit />)
         const remove = document.querySelector('.ant-select-selection-item-remove')
         if (!remove) throw new Error('the tag has no remove button')
         fireEvent.click(remove)
         await save()
         await waitFor(() => {
           expect(mocks.assign).toHaveBeenCalledWith(
             { tag: 'client' },
             { parentCompanyId: 'c1', childCompanyIds: [] },
           )
         })
       })

       it('keeps the selection and shows the message when the subcontractors are refused', async () => {
         mocks.assign.mockRejectedValue(new Error('A company in this list has subcontractors of its own'))
         render(<CompanyEdit />)
         await userEvent.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
         await userEvent.click(within(dropdown()).getByText('Free Co'))
         await save()
         await waitFor(() => {
           expect(mocks.messageError).toHaveBeenCalledWith(
             'The company was saved, but its subcontractors were not: A company in this list has subcontractors of its own',
           )
         })
         expect(mocks.navigate).not.toHaveBeenCalled()
         expect(screen.getByText('Linked Co')).toBeInTheDocument()
         expect(screen.getAllByText('Free Co').length).toBeGreaterThan(0)
       })

       it('does not call the function when the company fields fail to save', async () => {
         mocks.update.mockRejectedValue(new Error('duplicate name'))
         render(<CompanyEdit />)
         await userEvent.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
         await userEvent.click(within(dropdown()).getByText('Free Co'))
         await save()
         await waitFor(() => {
           expect(mocks.update).toHaveBeenCalled()
         })
         expect(mocks.assign).not.toHaveBeenCalled()
         expect(mocks.navigate).not.toHaveBeenCalled()
       })
     })

     describe('CompanyEdit works for and subcontractors exclude each other', () => {
       it('disables the picker, with the reason, when the company works for another company', async () => {
         state.values = { name: 'Edited Co', color_motif: 'red', works_for_company_id: 'z' }
         render(<CompanyEdit />)
         expect(screen.getByRole('combobox', { name: 'Sub-contractors' })).toBeDisabled()
         expect(
           screen.getByText(
             'This company works for another company, so it cannot have subcontractors.',
           ),
         ).toBeInTheDocument()
         await save()
         await waitFor(() => {
           expect(mocks.update).toHaveBeenCalled()
         })
         expect(mocks.assign).not.toHaveBeenCalled()
       })

       it('disables Works for company, with the reason, when it has subcontractors', async () => {
         render(<CompanyEdit />)
         expect(
           await screen.findByText(
             'This company has subcontractors, so it cannot work for another company.',
           ),
         ).toBeInTheDocument()
         expect(screen.getByRole('combobox', { name: 'Works for company' })).toBeDisabled()
       })

       it('shows the company it works for and clears it with null', async () => {
         state.companies = [company('c1', 'Edited Co'), company('a', 'Free Co')]
         state.values = { name: 'Sub Co', color_motif: 'red', works_for_company_id: 'p1' }
         render(<CompanyEdit />)
         expect(screen.getByText('Parent Co')).toBeInTheDocument()
         const clear = document.querySelector('.ant-select-clear')
         if (!clear) throw new Error('the clear button is missing')
         fireEvent.mouseDown(clear)
         await save()
         await waitFor(() => {
           expect(mocks.update).toHaveBeenCalledWith({
             resource: 'companies',
             id: 'c1',
             values: { name: 'Sub Co', color_motif: 'red', works_for_company_id: null },
             successNotification: false,
           })
         })
       })
     })
     ```
   **Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/companies`. **Expect:** every test in the folder passes (Create tests in `CompanyForms.test.tsx`, 10 in `CompanyEdit.test.tsx`, the tree, list, API and option tests). If a test fails because an antd element is named or placed differently (the tag remove button, the clear icon, the disabled combobox), **stop and report** the failing test and the actual DOM; do not loosen the assertion.
7. **Full gate.** Format the files you touched first: `pnpm exec prettier --write` on `assignSubcontractorCompany.ts`, its test, `subcontractorOptions.ts`, its test, `SubcontractorsField.tsx`, `WorksForCompanyField.tsx`, `CompanyEdit.tsx`, `CompanyEdit.test.tsx`, `CompanyForms.test.tsx`. Then `pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`. **Expect:** no lint or type errors (the one existing warning in `CleaningJobFilterBar.tsx` is fine), all tests pass. If `format:check` names an untouched file, ignore it.
8. **Manual check** (`pnpm db:reset && pnpm dev`, sign in as Admin).
   1. Edit The Tidy Team. Expect **Sub-contractors** to show Diamond MIP, Maids in Pink and Total Home Care as tags, and **Works for company** to be disabled with the reason.
   2. Create "Sparkle Sub" (no parent). Edit The Tidy Team, add "Sparkle Sub", save. Expect to land on the Companies list with "Sparkle Sub" under The Tidy Team, `Yes`.
   3. Edit The Tidy Team, remove "Sparkle Sub" and "Diamond MIP", save. Expect both top-level with `No`, and the other two still nested.
   4. Edit "Sparkle Sub". Expect **Sub-contractors** enabled and empty. Open the picker: it offers companies that work for nobody and have no subcontractors, and not The Tidy Team (it has subcontractors), not Sparkle Sub itself.
   5. Edit Sparkle Sub, pick one company as its subcontractor. Expect **Works for company** to become disabled at once. Clear the pick: it becomes enabled again.
   6. Edit Total Home Care (it works for The Tidy Team). Expect **Sub-contractors** disabled with the reason.
   7. Open the Edit page of a company in another browser tab and link one of its subcontractors elsewhere, then save the first tab's stale list. Expect the "The company was saved, but its subcontractors were not: ..." message and the page to stay.
   8. Sign in as User: the Edit page is not reachable, as before.
   Run `pnpm db:reset` afterwards.
9. **Docs.** No `AGENTS.md` change and no `docs/architecture` file (not a major architectural change).

## Rollback

Delete `api/assignSubcontractorCompany.ts` and its test, `utils/subcontractorOptions.ts` and its test, `components/SubcontractorsField.tsx`, and `pages/CompanyEdit.test.tsx`. Revert `CompanyEdit.tsx`, `WorksForCompanyField.tsx` and `CompanyForms.test.tsx` to their T3C-F60 state (`git checkout` of those three files). No database change. Links already saved stay.

## Conventional commits

Branch: `feat/T3C-F62-Subcontractors-Picker-Edit-Company` from `main` (after T3C-B61 and T3C-F60 are merged).

1. `feat(web): call assign_subcontractor_company` (the API file and its test; a small pair). Footer `Refs: T3C-F62`.
2. `feat(web): work out who can be a subcontractor` (`subcontractorOptions.ts` and its test). Footer `Refs: T3C-F62`.
3. `feat(web): pick subcontractors on the Edit Company page` (`SubcontractorsField.tsx`, `WorksForCompanyField.tsx`, `CompanyEdit.tsx`, `CompanyEdit.test.tsx`, `CompanyForms.test.tsx`). The page and its moved tests share one commit: the old Edit tests no longer match the page, so a code-only commit would be red. Footer `Refs: T3C-F62`.
4. `docs(plans): add the subcontractors picker plan` (this file). Footer `Refs: T3C-F62`.

Each commit also ends with the `Co-Authored-By` line.

PR title: `feat(web): pick subcontractors on the Edit Company page`
