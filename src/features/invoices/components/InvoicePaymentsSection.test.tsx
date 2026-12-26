import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvoicePayment } from '@/features/invoices/api/fetchInvoicePayments'
import { InvoicePaymentsSection } from '@/features/invoices/components/InvoicePaymentsSection'
import {
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'

const { access, mutateAsync, confirm, messageSuccess, messageError } = vi.hoisted(() => ({
  access: { can: true },
  mutateAsync: vi.fn(),
  confirm: vi.fn<(opts: { title: string; content?: string; onOk?: () => Promise<void> }) => void>(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: access.can } }),
}))
vi.mock('@/features/invoices/hooks/useInvoiceMutation', () => ({
  useInvoiceMutation: () => ({ mutateAsync, isPending: false }),
}))
vi.mock('@/features/invoices/components/MarkPaidModal', () => ({
  MarkPaidModal: ({ invoice }: { invoice: { invoice_number: string; paid_amount?: number } }) => (
    <div>
      Modal for {invoice.invoice_number} (paid {String(invoice.paid_amount ?? 0)})
    </div>
  ),
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    App: {
      ...antd.App,
      useApp: () => ({
        modal: { confirm },
        message: { success: messageSuccess, error: messageError },
      }),
    },
  }
})

const SENT_INVOICE = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  invoice_status_id: SENT_STATUS_ID,
  total: 200,
}

const FIRST_PAYMENT: InvoicePayment = {
  id: 'p1',
  invoice_id: 'i1',
  amount: 80,
  paid_on: '2026-12-03',
  payment_method: 'Cash',
  payment_reference: 'DEP-1',
  note: 'First deposit',
  created_at: '2026-12-03T10:00:00+00:00',
}

const PAYMENTS: InvoicePayment[] = [FIRST_PAYMENT]

beforeEach(() => {
  access.can = true
  mutateAsync.mockReset().mockResolvedValue(undefined)
  confirm.mockReset()
  messageSuccess.mockReset()
  messageError.mockReset()
})

describe('InvoicePaymentsSection', () => {
  it('shows Awaiting Payment and empty state when a Sent invoice has no payments', () => {
    render(<InvoicePaymentsSection invoice={SENT_INVOICE} payments={[]} isLoading={false} />)
    expect(screen.getByText('Awaiting Payment')).toBeInTheDocument()
    expect(screen.getByText('No payments recorded yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Record payment/ })).toBeInTheDocument()
  })

  it('shows partial payment progress, table rows, and opens MarkPaidModal from Record payment', async () => {
    render(<InvoicePaymentsSection invoice={SENT_INVOICE} payments={PAYMENTS} isLoading={false} />)
    expect(screen.getByText('40% Downpayment')).toBeInTheDocument()
    expect(screen.getAllByText('$80.00')).toHaveLength(2)
    expect(screen.getByText('$120.00')).toBeInTheDocument()
    expect(screen.getByText('Dec 3, 2026')).toBeInTheDocument()
    expect(screen.getByText('Cash')).toBeInTheDocument()
    expect(screen.getByText('DEP-1')).toBeInTheDocument()
    expect(screen.getByText('First deposit')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Record payment/ }))
    expect(screen.getByText('Modal for TT-20261201-01 (paid 80)')).toBeInTheDocument()
  })

  it('hides Record payment and Remove buttons for read-only users', () => {
    access.can = false
    render(<InvoicePaymentsSection invoice={SENT_INVOICE} payments={PAYMENTS} isLoading={false} />)
    expect(screen.queryByRole('button', { name: /Record payment/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull()
  })

  it('confirms and deletes a payment on a Paid invoice, warning it returns to Sent', async () => {
    render(
      <InvoicePaymentsSection
        invoice={{ ...SENT_INVOICE, invoice_status_id: PAID_STATUS_ID }}
        payments={[{ ...FIRST_PAYMENT, amount: 200 }]}
        isLoading={false}
      />,
    )
    expect(screen.getByText('Fully Paid')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Record payment/ })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Remove $200.00 payment' }))
    const opts = confirm.mock.calls[0]?.[0]
    expect(opts?.title).toBe('Remove $200.00 payment?')
    expect(opts?.content).toContain('return invoice TT-20261201-01 to Sent')
    await opts?.onOk?.()

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({ paymentId: 'p1' })
    })
    expect(messageSuccess).toHaveBeenCalledWith('Payment removed')
  })

  it('supports Partially Paid invoices and warns when removing the last partial payment returns to Sent', async () => {
    render(
      <InvoicePaymentsSection
        invoice={{ ...SENT_INVOICE, invoice_status_id: PARTIALLY_PAID_STATUS_ID }}
        payments={PAYMENTS}
        isLoading={false}
      />,
    )
    expect(screen.getByRole('button', { name: /Record payment/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove $80.00 payment' }))
    expect(confirm.mock.calls[0]?.[0]?.content).toContain('return invoice TT-20261201-01 to Sent')
  })

  it('hides edit controls on a Void invoice', () => {
    render(
      <InvoicePaymentsSection
        invoice={{ ...SENT_INVOICE, invoice_status_id: VOID_STATUS_ID }}
        payments={[]}
        isLoading={false}
      />,
    )
    expect(screen.queryByRole('button', { name: /Record payment/ })).toBeNull()
  })
})
