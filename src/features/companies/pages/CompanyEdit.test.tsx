import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyEdit } from '@/features/companies/pages/CompanyEdit'
import type { Company, CompanySubcontractor } from '@/types/db'

function company(id: string, name: string, color_motif = 'default'): Company {
  return {
    id,
    name,
    color_motif,
    default: false,
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
  }
}

const TREE = [
  company('c1', 'Edited Co'),
  company('b', 'Linked Co'),
  company('a', 'Free Co'),
  company('z', 'Boss Co'),
  company('w', 'Taken Co'),
]

const DEFAULT_LINKS: CompanySubcontractor[] = [
  { company_id: 'c1', subcontractor_id: 'b' },
  { company_id: 'z', subcontractor_id: 'w' },
]

const COMPLETE = {
  name: 'Edited Co',
  color_motif: 'red',
  email: 'hello@edited.example',
  company_billing_details: {
    name: null,
    invoice_email: 'accounts@edited.example',
    gst_percent: 10,
    address_line_1: '1 Road',
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0A1',
    country_code: 'CA',
  },
}

function complete(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...COMPLETE, ...extra }
}

const state = vi.hoisted(
  (): { values: Record<string, unknown>; companies: Company[]; links: CompanySubcontractor[] } => ({
    values: {},
    companies: [],
    links: [],
  }),
)
const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  invalidate: vi.fn(),
  navigate: vi.fn(),
  messageError: vi.fn(),
  messageSuccess: vi.fn(),
}))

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
  return { useForm, Edit }
})
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: { data: resource === 'company_subcontractors' ? state.links : state.companies },
    query: { isSuccess: true },
  }),
  useInvalidate: () => mocks.invalidate,
}))
vi.mock('react-router', () => ({ useNavigate: () => mocks.navigate }))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/companies/api/saveCompany', () => ({ saveCompany: mocks.save }))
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

let user: ReturnType<typeof userEvent.setup>

async function save() {
  await user.click(screen.getByRole('button', { name: 'Save' }))
}

beforeEach(() => {
  user = userEvent.setup({ delay: null })
  vi.clearAllMocks()
  mocks.save.mockResolvedValue('c1')
  mocks.invalidate.mockResolvedValue(undefined)
  state.companies = TREE
  state.links = DEFAULT_LINKS
  state.values = complete()
})

describe('CompanyEdit subcontractors', () => {
  it('shows the saved subcontractors as tags', () => {
    render(<CompanyEdit />)
    expect(screen.getByText('Linked Co')).toBeInTheDocument()
  })

  it('offers companies that do not have subcontractors of their own, including shared subcontractors', async () => {
    render(<CompanyEdit />)
    await user.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
    const list = within(dropdown())
    expect(list.getByText('Free Co')).toBeInTheDocument()
    expect(list.getByText('Linked Co')).toBeInTheDocument()
    expect(list.getByText('Taken Co')).toBeInTheDocument()
    expect(list.queryByText('Edited Co')).not.toBeInTheDocument()
    expect(list.queryByText('Boss Co')).not.toBeInTheDocument()
  })

  it('saves the company and leaves relationships alone when unchanged', async () => {
    render(<CompanyEdit />)
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({
          companyId: 'c1',
          name: 'Edited Co',
          colorMotif: 'red',
          worksForCompanyIds: null,
          subcontractorIds: null,
        }),
      )
    })
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/companies')
    })
  })

  it('sends the full list when a subcontractor is added', async () => {
    render(<CompanyEdit />)
    await user.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
    await user.click(within(dropdown()).getByText('Free Co'))
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ companyId: 'c1', subcontractorIds: ['b', 'a'] }),
      )
    })
    await waitFor(() => {
      expect(mocks.invalidate).toHaveBeenCalledWith({
        resource: 'companies',
        invalidates: ['all'],
      })
      expect(mocks.invalidate).toHaveBeenCalledWith({
        resource: 'company_subcontractors',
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
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ companyId: 'c1', subcontractorIds: [] }),
      )
    })
  })

  it('keeps the selection and shows the message when the save is refused, and does not navigate', async () => {
    mocks.save.mockRejectedValue(new Error('A company in this list has subcontractors of its own'))
    render(<CompanyEdit />)
    await user.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
    await user.click(within(dropdown()).getByText('Free Co'))
    await save()
    await waitFor(() => {
      expect(mocks.messageError).toHaveBeenCalledWith(
        'The company was not saved: A company in this list has subcontractors of its own',
      )
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
    expect(screen.getAllByText('Linked Co').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Free Co').length).toBeGreaterThan(0)
  })
})

describe('CompanyEdit works for and subcontractors exclude each other', () => {
  it('hides the subcontractor field when the company works for other companies', async () => {
    state.links = [
      { company_id: 'z', subcontractor_id: 'c1' },
      { company_id: 'a', subcontractor_id: 'c1' },
    ]
    render(<CompanyEdit />)
    expect(await screen.findByText('Boss Co')).toBeInTheDocument()
    expect(screen.getByText('Free Co')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Sub-contractors' })).not.toBeInTheDocument()
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ worksForCompanyIds: null, subcontractorIds: null }),
      )
    })
  })

  it('hides Works for companies when the company has subcontractors', async () => {
    render(<CompanyEdit />)
    expect(await screen.findByText('Linked Co')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Works for companies' })).not.toBeInTheDocument()
  })

  it('shows the subcontractor tags in the colour of each company', () => {
    state.companies = TREE.map((c) => (c.id === 'b' ? { ...c, color_motif: 'red' } : c))
    render(<CompanyEdit />)
    expect(screen.getByText('Linked Co').closest('.ant-tag')).toHaveClass('ant-tag-red')
  })

  it('clears Works for companies and sends empty array', async () => {
    state.companies = [company('c1', 'Sub Co'), company('a', 'Parent Co')]
    state.links = [{ company_id: 'a', subcontractor_id: 'c1' }]
    state.values = complete({ name: 'Sub Co' })
    render(<CompanyEdit />)
    expect(await screen.findByText('Parent Co')).toBeInTheDocument()
    const remove = document.querySelector('.ant-tag-close-icon')
    if (!remove) throw new Error('the tag has no close button')
    fireEvent.click(remove)
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({
          companyId: 'c1',
          name: 'Sub Co',
          colorMotif: 'red',
          worksForCompanyIds: [],
        }),
      )
    })
  })
})
