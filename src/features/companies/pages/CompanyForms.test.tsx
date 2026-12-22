import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfigProvider, Form } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyCreate } from '@/features/companies/pages/CompanyCreate'
import type { Company, CompanySubcontractor } from '@/types/db'

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  invalidate: vi.fn(),
  navigate: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

const dataState = vi.hoisted((): { companies: Company[]; links: CompanySubcontractor[] } => ({
  companies: [
    {
      id: 'p1',
      name: 'Parent Co',
      color_motif: 'magenta',
      default: false,
      email: null,
      contact_no: null,
      messenger_link: null,
      whatsapp: null,
    },
    {
      id: 'p2',
      name: 'Other Co',
      color_motif: 'blue',
      default: false,
      email: null,
      contact_no: null,
      messenger_link: null,
      whatsapp: null,
    },
  ],
  links: [],
}))

vi.mock('@refinedev/antd', () => {
  function useForm() {
    const [form] = Form.useForm()
    return {
      formProps: { form },
      saveButtonProps: {
        onClick: () => {
          form.submit()
        },
      },
    }
  }
  function Page({ children, saveButtonProps }: { children: ReactNode; saveButtonProps: object }) {
    return (
      <div>
        {children}
        <button type="button" {...saveButtonProps}>
          Save
        </button>
      </div>
    )
  }
  return { useForm, Create: Page }
})
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: {
      data: resource === 'company_subcontractors' ? dataState.links : dataState.companies,
    },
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

function renderCreate() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <CompanyCreate />
    </ConfigProvider>,
  )
}

async function fillRequired(name = 'Sparkle Co') {
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: name } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
    target: { value: 'hello@sparkle.example' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'Invoice email' }), {
    target: { value: 'accounts@sparkle.example' },
  })
  await user.type(screen.getByRole('spinbutton', { name: 'GST percent' }), '10')
  fireEvent.change(screen.getByRole('textbox', { name: 'Address line 1' }), {
    target: { value: '1 Main Street' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'City' }), {
    target: { value: 'Edmonton' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'Province or state' }), {
    target: { value: 'AB' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'Postal code' }), {
    target: { value: 'T5J 0A1' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'Country code' }), {
    target: { value: 'CA' },
  })
}

async function save() {
  await user.click(screen.getByRole('button', { name: 'Save' }))
}

beforeEach(() => {
  user = userEvent.setup({ delay: null })
  vi.clearAllMocks()
  mocks.save.mockResolvedValue('new-id')
  mocks.invalidate.mockResolvedValue(undefined)
})

describe('CompanyCreate', () => {
  it('saves the new company with the grey default colour when none is picked', async () => {
    renderCreate()
    await fillRequired()
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({
          companyId: null,
          name: 'Sparkle Co',
          colorMotif: 'default',
          worksForCompanyIds: null,
          subcontractorIds: null,
        }),
      )
    })
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/companies')
    })
  })

  it('saves the picked colour', async () => {
    renderCreate()
    await fillRequired()
    await user.click(screen.getByRole('combobox', { name: 'Color' }))
    await user.click(within(dropdown()).getByText('Lime'))
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ colorMotif: 'lime' }),
      )
    })
  })

  it('saves multiple parent companies it works for', async () => {
    renderCreate()
    await fillRequired('Sub Co')
    await user.click(screen.getByRole('combobox', { name: 'Works for companies' }))
    await user.click(within(dropdown()).getByText('Parent Co'))
    await user.click(within(dropdown()).getByText('Other Co'))
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ name: 'Sub Co', worksForCompanyIds: ['p1', 'p2'] }),
      )
    })
  })

  it('saves the contact details with the company and the billing details with the address, trimmed', async () => {
    renderCreate()
    await fillRequired('Bill Co')
    await user.type(screen.getByRole('textbox', { name: 'WhatsApp' }), '  +17805550201 ')
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalled()
    })
    const input = mocks.save.mock.calls[0]?.[1] as {
      contact: Record<string, unknown>
      billing: Record<string, unknown>
    }
    expect(input.contact).toMatchObject({
      email: 'hello@sparkle.example',
      contact_no: null,
      whatsapp: '+17805550201',
    })
    expect(input.billing).toMatchObject({
      invoice_email: 'accounts@sparkle.example',
      gst_percent: 10,
      city: 'Edmonton',
      address_line_2: null,
    })
  })

  it('does not save and shows the required messages when the required fields are empty', async () => {
    renderCreate()
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'No Co')
    await save()
    expect(await screen.findByText('Email is required')).toBeInTheDocument()
    expect(screen.getByText('Invoice email is required')).toBeInTheDocument()
    expect(screen.getByText('Address line 1 is required')).toBeInTheDocument()
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('shows the message and stays on the page when the save is refused', async () => {
    mocks.save.mockRejectedValue(new Error('You do not have permission to add companies'))
    renderCreate()
    await fillRequired('No Co')
    await save()
    await waitFor(() => {
      expect(mocks.messageError).toHaveBeenCalledWith(
        'The company was not saved: You do not have permission to add companies',
      )
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
  })
})
