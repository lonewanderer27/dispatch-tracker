import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { markInvoicePaid } from '@/features/invoices/api/markInvoicePaid'
import { recordInvoicePayment } from '@/features/invoices/api/recordInvoicePayment'
import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'
import { PARTIALLY_PAID_STATUS_ID, SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { RpcError } from '@/features/invoices/utils/rpcError'

const {
  markMutateAsync,
  partialMutateAsync,
  useInvoicePayments,
  useInvoice,
  messageSuccess,
  messageError,
} = vi.hoisted(() => ({
  markMutateAsync: vi.fn(),
  partialMutateAsync: vi.fn(),
  useInvoicePayments: vi.fn(),
  useInvoice: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/features/invoices/hooks/useInvoiceMutation', () => ({
  useInvoiceMutation: (fn: unknown) =>
    fn === recordInvoicePayment
      ? { mutateAsync: partialMutateAsync, isPending: false }
      : { mutateAsync: markMutateAsync, isPending: false },
}))
vi.mock('@/features/invoices/hooks/useInvoicePayments', () => ({
  useInvoicePayments: (id: unknown) => useInvoicePayments(id) as unknown,
}))
vi.mock('@/features/invoices/hooks/useInvoice', () => ({
  useInvoice: (id: unknown) => useInvoice(id) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    App: {
      ...antd.App,
      useApp: () => ({ message: { success: messageSuccess, error: messageError } }),
    },
  }
})

const invoice = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  status_id: SENT_STATUS_ID,
  total: 200,
  paid_amount: 0,
}

beforeEach(() => {
  markMutateAsync.mockReset().mockResolvedValue(undefined)
  partialMutateAsync.mockReset().mockResolvedValue(undefined)
  useInvoicePayments.mockReturnValue({ data: [] })
  useInvoice.mockReturnValue({ data: null })
  messageSuccess.mockReset()
  messageError.mockReset()
  expect(markInvoicePaid).toBeDefined()
})

describe('MarkPaidModal', () => {
  it('marks the invoice fully paid by default with method and reference, then closes', async () => {
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    expect(useInvoicePayments).toHaveBeenCalledWith(undefined)
    expect(useInvoice).toHaveBeenCalledWith(undefined)
    expect(screen.getByText('Record payment — TT-20261201-01')).toBeInTheDocument()
    expect(screen.getByText(/full remaining balance of \$200\.00/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByTitle('Cheque'))
    await userEvent.type(screen.getByLabelText('Reference'), ' 1042 ')
    await userEvent.type(screen.getByLabelText('Note'), ' Paid in full ')
    await userEvent.click(screen.getByRole('button', { name: 'Mark as fully paid' }))

    await waitFor(() => {
      expect(markMutateAsync).toHaveBeenCalledWith({
        invoiceId: 'i1',
        expectedStatusId: SENT_STATUS_ID,
        paidOn: dayjs().format('YYYY-MM-DD'),
        method: 'Cheque',
        reference: '1042',
        note: 'Paid in full',
      })
    })
    expect(partialMutateAsync).not.toHaveBeenCalled()
    expect(messageSuccess).toHaveBeenCalledWith('Invoice TT-20261201-01 marked paid')
    expect(onClose).toHaveBeenCalled()
  })

  it('switches to Partial payment, supports quick percentage fill, and records partial payment', async () => {
    useInvoicePayments.mockReturnValue({ data: [{ id: 'p1', amount: 50 }] })
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={{ ...invoice, paid_amount: 50 }} onClose={onClose} />)

    expect(screen.getByText('$50.00')).toBeInTheDocument()
    expect(screen.getByText('$150.00')).toBeInTheDocument()

    await userEvent.click(screen.getByText('Partial payment'))
    await userEvent.click(screen.getByRole('button', { name: '50% ($100.00)' }))

    expect(screen.getByText(/75% paid of total · \$50\.00 remaining/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Record partial payment' }))

    await waitFor(() => {
      expect(partialMutateAsync).toHaveBeenCalledWith({
        invoiceId: 'i1',
        expectedStatusId: SENT_STATUS_ID,
        amount: 100,
        paidOn: dayjs().format('YYYY-MM-DD'),
        method: null,
        reference: null,
        note: null,
      })
    })
    expect(markMutateAsync).not.toHaveBeenCalled()
    expect(messageSuccess).toHaveBeenCalledWith('Recorded $100.00 payment for TT-20261201-01')
    expect(onClose).toHaveBeenCalled()
  })

  it('rejects partial amount exceeding remaining balance', async () => {
    useInvoicePayments.mockReturnValue({ data: [{ id: 'p1', amount: 120 }] })
    render(<MarkPaidModal invoice={{ ...invoice, paid_amount: 120 }} onClose={vi.fn()} />)

    await userEvent.click(screen.getByText('Partial payment'))
    await userEvent.type(screen.getByLabelText('Payment amount (CAD)'), '90')
    await userEvent.click(screen.getByRole('button', { name: 'Record partial payment' }))

    expect(
      await screen.findByText(/cannot exceed remaining balance \(\$80\.00\)/),
    ).toBeInTheDocument()
    expect(partialMutateAsync).not.toHaveBeenCalled()
  })

  it('allows settling a Partially Paid invoice', async () => {
    const onClose = vi.fn()
    render(
      <MarkPaidModal
        invoice={{ ...invoice, status_id: PARTIALLY_PAID_STATUS_ID, paid_amount: 50 }}
        onClose={onClose}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Mark as fully paid' }))
    await waitFor(() => {
      expect(markMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          invoiceId: 'i1',
          expectedStatusId: PARTIALLY_PAID_STATUS_ID,
        }),
      )
    })
  })

  it('blocks payment submission when the invoice is already settled', () => {
    render(<MarkPaidModal invoice={{ ...invoice, paid_amount: 200 }} onClose={vi.fn()} />)
    expect(
      screen.getByText(
        'This invoice is already fully paid and cannot receive additional payments.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark as fully paid' })).toBeDisabled()
  })

  it('shows the database message and closes on a conflict', async () => {
    markMutateAsync.mockRejectedValue(
      new RpcError('That invoice was changed by someone else', '40001'),
    )
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark as fully paid' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('That invoice was changed by someone else')
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('shows the database message and stays open on another refusal', async () => {
    markMutateAsync.mockRejectedValue(
      new RpcError('The paid date cannot be in the future', '22023'),
    )
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark as fully paid' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('The paid date cannot be in the future')
    })
    expect(onClose).not.toHaveBeenCalled()
  })
})
