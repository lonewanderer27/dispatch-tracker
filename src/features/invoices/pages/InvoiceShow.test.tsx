import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvoiceDetail } from '@/features/invoices/api/fetchInvoice'
import { InvoiceShow } from '@/features/invoices/pages/InvoiceShow'
import {
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'

const {
  useInvoice,
  useInvoicePayments,
  useRenderedInvoice,
  printInvoiceHtml,
  actionsProps,
  messageError,
} = vi.hoisted(() => ({
  useInvoice: vi.fn(),
  useInvoicePayments: vi.fn(),
  useRenderedInvoice: vi.fn(),
  printInvoiceHtml: vi.fn(),
  actionsProps: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/features/invoices/hooks/useInvoice', () => ({
  useInvoice: (id: unknown) => useInvoice(id) as unknown,
}))
vi.mock('@/features/invoices/hooks/useInvoicePayments', () => ({
  useInvoicePayments: (id: unknown) => useInvoicePayments(id) as unknown,
}))
vi.mock('@/features/invoices/hooks/useRenderedInvoice', () => ({
  useRenderedInvoice: (body: unknown) => useRenderedInvoice(body) as unknown,
}))
vi.mock('@/features/invoices/components/InvoicePaymentsSection', () => ({
  InvoicePaymentsSection: ({
    invoice,
    payments,
  }: {
    invoice: { invoice_number: string }
    payments: { amount: number }[]
  }) => (
    <div>
      Payments section for {invoice.invoice_number} ({String(payments.length)} payments)
    </div>
  ),
}))
vi.mock('@/features/invoices/utils/printInvoiceHtml', () => ({ printInvoiceHtml }))
const useCleaningJobUpdatesMock = vi.fn()
const useInvoicesUpdatesMock = vi.fn()

vi.mock('@/shared/status-stepper/useCleaningJobUpdates', () => ({
  useCleaningJobUpdates: (...args: unknown[]) => useCleaningJobUpdatesMock(...args) as unknown,
}))
vi.mock('@/shared/status-stepper/useInvoicesUpdates', () => ({
  useInvoicesUpdates: (...args: unknown[]) => useInvoicesUpdatesMock(...args) as unknown,
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
vi.mock('@/features/invoices/components/InvoiceActions', () => ({
  InvoiceActions: (props: unknown) => {
    actionsProps(props)
    return <span>status actions</span>
  },
}))
vi.mock('@refinedev/antd', () => ({
  Show: ({
    title,
    headerButtons,
    children,
  }: {
    title: string
    headerButtons: () => ReactNode
    children: ReactNode
  }) => (
    <div>
      <h1>{title}</h1>
      {headerButtons()}
      {children}
    </div>
  ),
}))
// The toasts come from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) } }
})

const SENT: InvoiceDetail = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: '2026-12-15',
  issued_by_company_id: 'co1',
  client_id: null,
  bill_to_company_id: 'co2',
  invoice_template_id: 't1',
  invoice_status_id: SENT_STATUS_ID,
  description: null,
  notes: null,
  terms_and_conditions: null,
  void_reason: null,
  gst_percent: 5,
  subtotal: 200,
  gst_amount: 10,
  tip: 0,
  total: 210,
  total_hours: 2,
  show_qty: false,
  show_hours: true,
  paid_on: null,
  paid_amount: 0,
  updated_at: '2026-12-01T10:00:00.123456+00:00',
  invoice_lines: [
    {
      position: 1,
      description: 'Deep clean',
      service_date: null,
      customer_name: null,
      service_address: null,
      quantity: null,
      hours: 2,
      unit_price: 100,
    },
  ],
  invoice_templates: { variant: 'classic' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: { name: 'Maids in Pink' },
  clients: null,
  invoice_cleaning_jobs: [],
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/invoices/show/:id" element={<InvoiceShow />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useCleaningJobUpdatesMock.mockReset().mockReturnValue({ data: [], isLoading: false })
  useInvoicesUpdatesMock.mockReset().mockReturnValue({ data: [], isLoading: false })
  useInvoice.mockReturnValue({ data: SENT, isLoading: false, error: null })
  useInvoicePayments.mockReturnValue({ data: [], isLoading: false })
  useRenderedInvoice.mockReturnValue({
    data: '<p>Invoice page</p>',
    isFetching: false,
    error: null,
  })
  printInvoiceHtml.mockResolvedValue(undefined)
})

describe('InvoiceShow', () => {
  it('shows the number, status, bill-to, issuer, dates and total', () => {
    renderAt('/invoices/show/i1')
    expect(useInvoice).toHaveBeenCalledWith('i1')
    expect(screen.getByRole('heading', { name: 'Invoice TT-20261201-01' })).toBeInTheDocument()
    expect(screen.getByText('Sent')).toBeInTheDocument()
    expect(screen.getByText('Maids in Pink')).toBeInTheDocument()
    expect(screen.getByText('Company')).toBeInTheDocument()
    expect(screen.getByText('The Tidy Team')).toBeInTheDocument()
    expect(screen.getByText('Dec 1, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 15, 2026')).toBeInTheDocument()
    expect(screen.getByText('$210.00')).toBeInTheDocument()
    expect(screen.getByText('Notes')).toBeInTheDocument()
    expect(screen.getByText(/It was great doing business with you!/)).toBeInTheDocument()
    expect(screen.getByText('Terms and conditions')).toBeInTheDocument()
    expect(screen.getByText('Please make the payment by the due date.')).toBeInTheDocument()
    expect(screen.getByText('Payments section for TT-20261201-01 (0 payments)')).toBeInTheDocument()
  })

  it('shows the notes stored on the invoice', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, notes: 'Thanks again!\n\nCall us any time.' },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText(/Thanks again!/)).toBeInTheDocument()
    expect(screen.queryByText(/It was great doing business with you!/)).toBeNull()
  })

  it('shows the terms and conditions stored on the invoice', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, terms_and_conditions: 'Payment within 14 days.' },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Payment within 14 days.')).toBeInTheDocument()
    expect(screen.queryByText('Please make the payment by the due date.')).toBeNull()
  })

  it('shows Template default when a company_billed_to_id template has null notes or terms', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, invoice_templates: { variant: 'classic', company_billed_to_id: 'co2' } },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getAllByText('Template default')).toHaveLength(2)
    expect(screen.queryByText(/It was great doing business with you!/)).toBeNull()
  })

  it('renders the saved invoice in the sandboxed frame', () => {
    renderAt('/invoices/show/i1')
    expect(useRenderedInvoice).toHaveBeenCalledWith({ invoice_id: 'i1' })
    expect(screen.getByTitle('Invoice')).toHaveAttribute('srcdoc', '<p>Invoice page</p>')
  })

  it('prints the page it shows', async () => {
    renderAt('/invoices/show/i1')
    await userEvent.click(screen.getByRole('button', { name: /Print \/ Save as PDF/ }))
    expect(printInvoiceHtml).toHaveBeenCalledWith('<p>Invoice page</p>')
  })

  it('shows why printing failed', async () => {
    printInvoiceHtml.mockRejectedValue(new Error('Printing is blocked'))
    renderAt('/invoices/show/i1')
    await userEvent.click(screen.getByRole('button', { name: /Print \/ Save as PDF/ }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('Printing is blocked')
    })
  })

  it('cannot print before the page has loaded', () => {
    useRenderedInvoice.mockReturnValue({ data: undefined, isFetching: true, error: null })
    renderAt('/invoices/show/i1')
    expect(screen.getByRole('button', { name: /Print \/ Save as PDF/ })).toBeDisabled()
  })

  it('cannot print a draft', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, invoice_status_id: DRAFT_STATUS_ID },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByRole('button', { name: /Print \/ Save as PDF/ })).toBeDisabled()
  })

  it('offers the status buttons of the list, labelled and without View', () => {
    renderAt('/invoices/show/i1')
    expect(actionsProps).toHaveBeenLastCalledWith({
      invoice: {
        id: 'i1',
        invoice_number: 'TT-20261201-01',
        status_id: SENT_STATUS_ID,
        total: 210,
        paid_amount: 0,
      },
      withLabels: true,
      hideView: true,
    })
  })

  it('shows the payments list on a paid invoice and omits it on a draft', () => {
    useInvoicePayments.mockReturnValue({
      data: [{ id: 'p1', amount: 210, paid_on: '2026-12-05' }],
      isLoading: false,
    })
    useInvoice.mockReturnValue({
      data: { ...SENT, invoice_status_id: PAID_STATUS_ID, paid_on: '2026-12-05', paid_amount: 210 },
      isLoading: false,
      error: null,
    })
    const { unmount } = renderAt('/invoices/show/i1')
    expect(screen.getByText('Payments section for TT-20261201-01 (1 payments)')).toBeInTheDocument()
    unmount()

    useInvoice.mockReturnValue({
      data: { ...SENT, invoice_status_id: DRAFT_STATUS_ID },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.queryByText(/Payments section for/)).toBeNull()
  })

  it('shows a voided invoice with its reason', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, invoice_status_id: VOID_STATUS_ID, void_reason: 'Billed twice' },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Void')).toBeInTheDocument()
    expect(screen.getByText('Voided: Billed twice')).toBeInTheDocument()
  })

  it('links to each cleaning job covered by the invoice', () => {
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        invoice_cleaning_jobs: [
          {
            cleaning_job_id: 'j1',
            cleaning_jobs: {
              id: 'j1',
              cleaning_status_id: '10000000-0000-0000-0000-000000000004',
              created_at: '2026-11-24T09:00:00+00:00',
              schedule: '2026-12-01T09:00:00+00:00',
              description: 'Deep clean',
              total_rate: 150,
              clients: { name: 'Ellen Park' },
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    const jobLink = screen.getByRole('link', { name: /Ellen Park.*\$150\.00/ })
    expect(jobLink).toHaveAttribute('href', '/cleaning-jobs/show/j1')
  })

  it('renders a client-billed invoice linked to a cleaning job with null description', () => {
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        client_id: 'c1',
        bill_to_company_id: null,
        bill_to_company: null,
        clients: { name: 'Xavier Ashby' },
        invoice_cleaning_jobs: [
          {
            cleaning_job_id: 'j1',
            cleaning_jobs: {
              id: 'j1',
              cleaning_status_id: '10000000-0000-0000-0000-000000000004',
              created_at: '2026-11-24T09:00:00+00:00',
              schedule: '2026-12-01T09:00:00+00:00',
              description: null,
              total_rate: 150,
              clients: { name: 'Xavier Ashby' },
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    const jobLink = screen.getByRole('link', { name: /Tue 1 Dec 2026.*\(\$150\.00\)/ })
    expect(jobLink).toHaveAttribute('href', '/cleaning-jobs/show/j1')
    expect(jobLink.textContent).not.toContain('—')
  })

  it('shows Total manpower hours and Tip when tip > 0', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, tip: 25, total: 235, total_hours: 6 },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Total manpower hours')).toBeInTheDocument()
    expect(screen.getByText('Total manpower hours').closest('tr')).toHaveTextContent('6')
    expect(screen.getByText('Tip')).toBeInTheDocument()
    expect(screen.getByText('$25.00')).toBeInTheDocument()
  })

  it('hides Total manpower hours when show_hours is false', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, show_qty: true, show_hours: false, total_hours: 0 },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.queryByText('Total manpower hours')).not.toBeInTheDocument()
  })

  it('renders the lifecycle stepper at the top with job, Partially Paid, and Paid dates', () => {
    useCleaningJobUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'u1',
          cleaning_job_id: 'j1',
          old_status_id: null,
          new_status_id: '10000000-0000-0000-0000-000000000001',
          changed_by: null,
          created_at: '2026-11-24T09:00:00+00:00',
        },
        {
          id: 'u2',
          cleaning_job_id: 'j1',
          old_status_id: '10000000-0000-0000-0000-000000000003',
          new_status_id: '10000000-0000-0000-0000-000000000004',
          changed_by: null,
          created_at: '2026-12-01T14:00:00+00:00',
        },
      ],
      isLoading: false,
    })
    useInvoicesUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'iu1',
          invoice_id: 'i1',
          old_status_id: '20000000-0000-0000-0000-000000000001',
          new_status_id: SENT_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-02T12:00:00+00:00',
        },
        {
          id: 'iu2',
          invoice_id: 'i1',
          old_status_id: SENT_STATUS_ID,
          new_status_id: '20000000-0000-0000-0000-000000000005',
          changed_by: null,
          created_at: '2026-12-04T12:00:00+00:00',
        },
        {
          id: 'iu3',
          invoice_id: 'i1',
          old_status_id: '20000000-0000-0000-0000-000000000005',
          new_status_id: PAID_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-08T12:00:00+00:00',
        },
      ],
      isLoading: false,
    })
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        invoice_status_id: PAID_STATUS_ID,
        paid_on: '2026-12-08',
        paid_amount: 210,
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
      },
      isLoading: false,
      error: null,
    })

    renderAt('/invoices/show/i1')

    expect(screen.getByText('Booked')).toBeInTheDocument()
    expect(screen.getByText('Awaiting Payment')).toBeInTheDocument()
    expect(screen.getByText('Partially Paid')).toBeInTheDocument()
    expect(screen.getByText('Fully Paid')).toBeInTheDocument()
    expect(screen.getByText('Nov 24, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 2, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 4, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 8, 2026')).toBeInTheDocument()
  })

  it('links Bill to to the client view page when billed to a client', () => {
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        client_id: 'c1',
        bill_to_company_id: null,
        bill_to_company: null,
        clients: { name: 'Xavier Ashby' },
      },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByRole('link', { name: 'Xavier Ashby' })).toHaveAttribute(
      'href',
      '/clients/show/c1',
    )
  })

  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/show/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })
})
