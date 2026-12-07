import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyCreate } from '@/features/companies/pages/CompanyCreate'

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  invalidate: vi.fn(),
  navigate: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

// Refine's useForm, reduced to a real antd form. Save submits it; the page's own onFinish runs.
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
  function useSelect() {
    return {
      selectProps: {
        options: [
          { label: 'Parent Co', value: 'p1' },
          { label: 'Other Co', value: 'p2' },
        ],
      },
      query: {
        data: {
          data: [
            { id: 'p1', name: 'Parent Co', color_motif: 'default' },
            { id: 'p2', name: 'Other Co', color_motif: 'default' },
          ],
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
  return { useForm, useSelect, Create: Page }
})
vi.mock('@refinedev/core', () => ({ useInvalidate: () => mocks.invalidate }))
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

// Fills every required field, so the form passes its rules and Save goes through.
async function fillRequired(name = 'Sparkle Co') {
  await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), name)
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'hello@sparkle.example')
  await userEvent.type(
    screen.getByRole('textbox', { name: 'Invoice email' }),
    'accounts@sparkle.example',
  )
  await userEvent.type(screen.getByRole('spinbutton', { name: 'GST percent' }), '10')
  await userEvent.type(screen.getByRole('textbox', { name: 'Address line 1' }), '1 Main Street')
  await userEvent.type(screen.getByRole('textbox', { name: 'City' }), 'Edmonton')
  await userEvent.type(screen.getByRole('textbox', { name: 'Province or state' }), 'AB')
  await userEvent.type(screen.getByRole('textbox', { name: 'Postal code' }), 'T5J 0A1')
  await userEvent.type(screen.getByRole('textbox', { name: 'Country code' }), 'CA')
}

async function save() {
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
}

// Filling every required field types into nine inputs; under a full run that can pass the default 5 s.
vi.setConfig({ testTimeout: 20_000 })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.save.mockResolvedValue('new-id')
  mocks.invalidate.mockResolvedValue(undefined)
})

describe('CompanyCreate', () => {
  it('saves the new company with the grey default colour when none is picked', async () => {
    render(<CompanyCreate />)
    await fillRequired()
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({
          companyId: null,
          name: 'Sparkle Co',
          colorMotif: 'default',
          worksForCompanyId: null,
          subcontractorIds: null,
        }),
      )
    })
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/companies')
    })
  })

  it('saves the picked colour', async () => {
    render(<CompanyCreate />)
    await fillRequired()
    await userEvent.click(screen.getByRole('combobox', { name: 'Color' }))
    await userEvent.click(within(dropdown()).getByText('Lime'))
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ colorMotif: 'lime' }),
      )
    })
  })

  it('saves the company it works for', async () => {
    render(<CompanyCreate />)
    await fillRequired('Sub Co')
    await userEvent.click(screen.getByRole('combobox', { name: 'Works for company' }))
    await userEvent.click(within(dropdown()).getByText('Parent Co'))
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ name: 'Sub Co', worksForCompanyId: 'p1' }),
      )
    })
  })

  it('saves the contact details with the company and the billing details with the address, trimmed', async () => {
    render(<CompanyCreate />)
    await fillRequired('Bill Co')
    await userEvent.type(screen.getByRole('textbox', { name: 'WhatsApp' }), '  +17805550201 ')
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
    render(<CompanyCreate />)
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'No Co')
    await save()
    expect(await screen.findByText('Email is required')).toBeInTheDocument()
    expect(screen.getByText('Invoice email is required')).toBeInTheDocument()
    expect(screen.getByText('Address line 1 is required')).toBeInTheDocument()
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('shows the message and stays on the page when the save is refused', async () => {
    mocks.save.mockRejectedValue(new Error('You do not have permission to add companies'))
    render(<CompanyCreate />)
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
