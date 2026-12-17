import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'
import { SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { RpcError } from '@/features/invoices/utils/rpcError'

const { mutateAsync, messageSuccess, messageError } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/features/invoices/hooks/useInvoiceMutation', () => ({
  useInvoiceMutation: () => ({ mutateAsync, isPending: false }),
}))
// The toasts come from App.useApp(); the test checks what it is asked to show.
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

const invoice = { id: 'i1', invoice_number: 'TT-20261201-01', status_id: SENT_STATUS_ID }

beforeEach(() => {
  mutateAsync.mockResolvedValue(undefined)
})

describe('MarkPaidModal', () => {
  it('marks the invoice paid today with the method and reference, then closes', async () => {
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    expect(screen.getByText('Mark TT-20261201-01 paid')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByTitle('Cheque'))
    await userEvent.type(screen.getByLabelText('Reference'), ' 1042 ')
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        invoiceId: 'i1',
        expectedStatusId: SENT_STATUS_ID,
        paidOn: dayjs().format('YYYY-MM-DD'),
        method: 'Cheque',
        reference: '1042',
      })
    })
    expect(messageSuccess).toHaveBeenCalledWith('Invoice TT-20261201-01 marked paid')
    expect(onClose).toHaveBeenCalled()
  })

  it('sends no method or reference when they are left empty', async () => {
    render(<MarkPaidModal invoice={invoice} onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ method: null, reference: null }),
      )
    })
  })

  it('shows the database message and closes on a conflict, as the list reloads', async () => {
    mutateAsync.mockRejectedValue(new RpcError('That invoice was changed by someone else', '40001'))
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('That invoice was changed by someone else')
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('shows the database message and stays open on another refusal', async () => {
    mutateAsync.mockRejectedValue(new RpcError('The paid date cannot be in the future', '22023'))
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('The paid date cannot be in the future')
    })
    expect(onClose).not.toHaveBeenCalled()
  })
})
