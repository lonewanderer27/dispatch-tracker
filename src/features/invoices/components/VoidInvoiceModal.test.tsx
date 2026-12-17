import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { VoidInvoiceModal } from '@/features/invoices/components/VoidInvoiceModal'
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

describe('VoidInvoiceModal', () => {
  it('says voiding cannot be undone', () => {
    render(<VoidInvoiceModal invoice={invoice} onClose={vi.fn()} />)
    expect(screen.getByText('Void TT-20261201-01?')).toBeInTheDocument()
    expect(screen.getByText(/Voiding cannot be undone/)).toBeInTheDocument()
  })

  it('voids with the status seen and the reason, then says how to see it', async () => {
    const onClose = vi.fn()
    render(<VoidInvoiceModal invoice={invoice} onClose={onClose} />)
    await userEvent.type(screen.getByLabelText('Reason'), ' Billed twice ')
    await userEvent.click(screen.getByRole('button', { name: 'Void invoice' }))
    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        invoiceId: 'i1',
        expectedStatusId: SENT_STATUS_ID,
        reason: 'Billed twice',
      })
    })
    expect(messageSuccess).toHaveBeenCalledWith(
      'Invoice TT-20261201-01 voided. Turn on "Show voided" in the invoices list to see it.',
    )
    expect(onClose).toHaveBeenCalled()
  })

  it('sends no reason when it is left empty', async () => {
    render(<VoidInvoiceModal invoice={invoice} onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Void invoice' }))
    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ reason: null }))
    })
  })

  it('shows the database message and closes on a conflict', async () => {
    mutateAsync.mockRejectedValue(new RpcError('That invoice was changed by someone else', '40001'))
    const onClose = vi.fn()
    render(<VoidInvoiceModal invoice={invoice} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Void invoice' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('That invoice was changed by someone else')
    })
    expect(onClose).toHaveBeenCalled()
  })
})
