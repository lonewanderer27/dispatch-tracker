import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvoiceDetail } from '@/features/invoices/api/fetchInvoice'
import { InvoiceEdit } from '@/features/invoices/pages/InvoiceEdit'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'

const { useInvoice, formProps, messageInfo } = vi.hoisted(() => ({
  useInvoice: vi.fn(),
  formProps: vi.fn(),
  messageInfo: vi.fn(),
}))

vi.mock('@/features/invoices/hooks/useInvoice', () => ({
  useInvoice: (id: unknown) => useInvoice(id) as unknown,
}))
// The form reaches the Supabase client; this test only checks what the page gives it.
vi.mock('@/features/invoices/components/InvoiceForm', () => ({
  InvoiceForm: (props: unknown) => {
    formProps(props)
    return <div>invoice form</div>
  },
}))
vi.mock('@refinedev/antd', () => ({
  Edit: ({ title, children }: { title: string; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}))
// The notice comes from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { info: messageInfo } }) } }
})

const DRAFT: InvoiceDetail = {
  id: 'i1',
  invoice_number: 'TT-20261209-01',
  invoice_date: '2026-12-09',
  due_date: null,
  issued_by_company_id: 'co1',
  client_id: 'c1',
  bill_to_company_id: null,
  invoice_template_id: 't1',
  invoice_status_id: DRAFT_STATUS_ID,
  description: null,
  notes: 'Gate code 1234',
  terms_and_conditions: 'Net 14',
  void_reason: null,
  gst_percent: 5,
  subtotal: 200,
  gst_amount: 10,
  tip: 0,
  total: 210,
  total_hours: 0,
  show_qty: true,
  show_hours: false,
  paid_on: null,
  paid_amount: 0,
  updated_at: '2026-12-09T10:00:00.123456+00:00',
  invoice_lines: [
    {
      position: 1,
      description: 'Deep clean',
      service_date: null,
      customer_name: null,
      service_address: null,
      quantity: 2,
      hours: null,
      unit_price: 100,
    },
  ],
  invoice_templates: { variant: 'classic' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: null,
  clients: { name: 'Ellen Park' },
  invoice_cleaning_jobs: [
    {
      cleaning_job_id: 'j1',
      cleaning_jobs: {
        id: 'j1',
        cleaning_status_id: '10000000-0000-0000-0000-000000000004',
        created_at: '2026-11-24T09:00:00+00:00',
        schedule: '2026-12-01T09:00:00+00:00',
        description: 'Deep clean',
        total_rate: 200,
        clients: { name: 'Ellen Park' },
      },
    },
  ],
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/invoices/edit/:id" element={<InvoiceEdit />} />
        <Route path="/invoices/show/:id" element={<h1>Invoice page</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useInvoice.mockReturnValue({ data: DRAFT, isLoading: false, error: null })
})

describe('InvoiceEdit', () => {
  it('opens the form prefilled, with the updated_at string exactly as loaded', () => {
    renderAt('/invoices/edit/i1')
    expect(useInvoice).toHaveBeenCalledWith('i1')
    expect(screen.getByRole('heading', { name: 'Edit invoice TT-20261209-01' })).toBeInTheDocument()
    const props = formProps.mock.lastCall?.[0] as {
      invoiceId: string
      invoiceNumber: string
      expectedUpdatedAt: string
      initialValues: { client_id?: string; notes?: string; variant?: string }
    }
    expect(props.invoiceId).toBe('i1')
    expect(props.invoiceNumber).toBe('TT-20261209-01')
    expect(props.expectedUpdatedAt).toBe('2026-12-09T10:00:00.123456+00:00')
    expect(props.initialValues).toMatchObject({
      client_id: 'c1',
      notes: 'Gate code 1234',
      variant: 'classic',
    })
  })

  it('sends a sent invoice to its View page with a notice', () => {
    useInvoice.mockReturnValue({
      data: { ...DRAFT, invoice_status_id: SENT_STATUS_ID },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/edit/i1')
    expect(screen.getByRole('heading', { name: 'Invoice page' })).toBeInTheDocument()
    expect(messageInfo).toHaveBeenCalledWith('Only a draft invoice can be edited.')
    expect(formProps).not.toHaveBeenCalled()
  })

  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/edit/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })

  it('shows no form while it loads', () => {
    useInvoice.mockReturnValue({ data: undefined, isLoading: true, error: null })
    renderAt('/invoices/edit/i1')
    expect(screen.getByRole('heading', { name: 'Edit invoice' })).toBeInTheDocument()
    expect(formProps).not.toHaveBeenCalled()
  })
})
