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
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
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

// Stable data, as React Query returns it: a fresh object each render would make the page re-render forever.
const parents = vi.hoisted(() => ({
  data: { data: [{ id: 'p1', name: 'Parent Co', color_motif: 'default' }] },
}))

const state = vi.hoisted((): { values: Record<string, unknown>; companies: Company[] } => ({
  values: {},
  companies: [],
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
    return {
      selectProps: { options: [{ label: 'Parent Co', value: 'p1' }] },
      query: parents,
    }
  }
  function Edit({ children, saveButtonProps }: { children: ReactNode; saveButtonProps: object }) {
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
    expect(mocks.update.mock.invocationCallOrder[0] ?? 0).toBeLessThan(
      mocks.assign.mock.invocationCallOrder[0] ?? 0,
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
    const remove = document.querySelector('.ant-tag-close-icon')
    if (!remove) throw new Error('the tag has no close button')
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
    mocks.assign.mockRejectedValue(
      new Error('A company in this list has subcontractors of its own'),
    )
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
    expect(screen.getAllByText('Linked Co').length).toBeGreaterThan(0)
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
  it('hides the subcontractor field when the company works for another company', async () => {
    state.values = { name: 'Edited Co', color_motif: 'red', works_for_company_id: 'z' }
    render(<CompanyEdit />)
    expect(screen.queryByRole('combobox', { name: 'Sub-contractors' })).not.toBeInTheDocument()
    await save()
    await waitFor(() => {
      expect(mocks.update).toHaveBeenCalled()
    })
    expect(mocks.assign).not.toHaveBeenCalled()
  })

  it('hides Works for company when the company has subcontractors', async () => {
    render(<CompanyEdit />)
    expect(await screen.findByText('Linked Co')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Works for company' })).not.toBeInTheDocument()
  })

  it('shows the subcontractor tags in the colour of each company', () => {
    state.companies = TREE.map((company) =>
      company.id === 'b' ? { ...company, color_motif: 'red' } : company,
    )
    render(<CompanyEdit />)
    expect(screen.getByText('Linked Co').closest('.ant-tag')).toHaveClass('ant-tag-red')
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
