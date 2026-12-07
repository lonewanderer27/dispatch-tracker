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
    works_for_company_id: worksFor,
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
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

// A form that passes every required rule: the company's email and the billing and address fields.
const COMPLETE = {
  name: 'Edited Co',
  color_motif: 'red',
  email: 'hello@edited.example',
  company_billing_details: {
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

// Stable data, as React Query returns it: a fresh object each render would make the page re-render forever.
const parents = vi.hoisted(() => ({
  data: { data: [{ id: 'p1', name: 'Parent Co', color_motif: 'default' }] },
}))

const state = vi.hoisted((): { values: Record<string, unknown>; companies: Company[] } => ({
  values: {},
  companies: [],
}))
const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  invalidate: vi.fn(),
  navigate: vi.fn(),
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

async function save() {
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.save.mockResolvedValue('c1')
  mocks.invalidate.mockResolvedValue(undefined)
  state.companies = TREE
  state.values = complete()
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

  it('saves the company and leaves the subcontractors alone when the list is unchanged', async () => {
    render(<CompanyEdit />)
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({
          companyId: 'c1',
          name: 'Edited Co',
          colorMotif: 'red',
          worksForCompanyId: null,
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
    await userEvent.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
    await userEvent.click(within(dropdown()).getByText('Free Co'))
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
    await userEvent.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
    await userEvent.click(within(dropdown()).getByText('Free Co'))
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
  it('hides the subcontractor field when the company works for another company', async () => {
    state.values = complete({ works_for_company_id: 'z' })
    render(<CompanyEdit />)
    expect(screen.queryByRole('combobox', { name: 'Sub-contractors' })).not.toBeInTheDocument()
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ worksForCompanyId: 'z', subcontractorIds: null }),
      )
    })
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
    state.values = complete({ name: 'Sub Co', works_for_company_id: 'p1' })
    render(<CompanyEdit />)
    expect(screen.getByText('Parent Co')).toBeInTheDocument()
    const clear = document.querySelector('.ant-select-clear')
    if (!clear) throw new Error('the clear button is missing')
    fireEvent.mouseDown(clear)
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({
          companyId: 'c1',
          name: 'Sub Co',
          colorMotif: 'red',
          worksForCompanyId: null,
        }),
      )
    })
  })
})

describe('CompanyEdit contact and billing details', () => {
  it('shows the contact and billing fields', () => {
    render(<CompanyEdit />)
    for (const label of [
      'Email',
      'Contact number',
      'Invoice email',
      'GST percent',
      'Address line 1',
      'Province or state',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
  })

  it('saves the contact details to the company and the billing details to the billing row, trimmed', async () => {
    state.values = complete({
      email: '  hello@edited.example ',
      contact_no: '   ',
      company_billing_details: {
        ...COMPLETE.company_billing_details,
        invoice_email: '  accounts@edited.example ',
        city: 'Edmonton',
      },
    })
    render(<CompanyEdit />)
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalled()
    })
    expect(mocks.save).toHaveBeenCalledTimes(1)
    const input = mocks.save.mock.calls[0]?.[1] as {
      contact: Record<string, unknown>
      billing: Record<string, unknown>
    }
    expect(input.contact).toMatchObject({ email: 'hello@edited.example', contact_no: null })
    expect(input.billing).toMatchObject({
      invoice_email: 'accounts@edited.example',
      city: 'Edmonton',
      address_line_2: null,
    })
  })

  it('does not save and shows the required messages when the email and billing fields are empty', async () => {
    state.values = { name: 'Edited Co', color_motif: 'red' }
    render(<CompanyEdit />)
    await save()
    expect(await screen.findByText('Email is required')).toBeInTheDocument()
    expect(screen.getByText('Invoice email is required')).toBeInTheDocument()
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('shows the message and does not navigate when the save is refused', async () => {
    mocks.save.mockRejectedValue(new Error('new row violates check constraint'))
    render(<CompanyEdit />)
    await save()
    await waitFor(() => {
      expect(mocks.messageError).toHaveBeenCalledWith(
        'The company was not saved: new row violates check constraint',
      )
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
  })
})
