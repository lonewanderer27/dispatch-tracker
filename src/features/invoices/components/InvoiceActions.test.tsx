import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InvoiceActions } from '@/features/invoices/components/InvoiceActions'
import {
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'

const { access, mutateAsync, confirm, messageSuccess, messageError } = vi.hoisted(() => ({
  access: { can: true },
  mutateAsync: vi.fn(),
  confirm: vi.fn<(options: { title: string; onOk?: () => Promise<void> }) => void>(),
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
  MarkPaidModal: ({ invoice }: { invoice: { invoice_number: string } }) => (
    <div>Mark paid form for {invoice.invoice_number}</div>
  ),
}))
vi.mock('@/features/invoices/components/VoidInvoiceModal', () => ({
  VoidInvoiceModal: ({ invoice }: { invoice: { invoice_number: string } }) => (
    <div>Void form for {invoice.invoice_number}</div>
  ),
}))
// The dialog and the toasts come from App.useApp(); the test checks what they are asked to show.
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

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>
}

function renderActions(statusId: string, props: { withLabels?: boolean; hideView?: boolean } = {}) {
  return render(
    <MemoryRouter initialEntries={['/invoices']}>
      <InvoiceActions
        invoice={{ id: 'i1', invoice_number: 'TT-20261201-01', status_id: statusId }}
        {...props}
      />
      <LocationProbe />
    </MemoryRouter>,
  )
}

function buttonNames() {
  return screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))
}

beforeEach(() => {
  access.can = true
  mutateAsync.mockResolvedValue(undefined)
})

describe('InvoiceActions', () => {
  it.each([
    [DRAFT_STATUS_ID, ['View', 'Edit', 'Void']],
    [SENT_STATUS_ID, ['View', 'Mark paid', 'Void']],
    [PARTIALLY_PAID_STATUS_ID, ['View', 'Mark paid']],
    [PAID_STATUS_ID, ['View', 'Unmark paid']],
    [VOID_STATUS_ID, ['View']],
  ])('offers the actions of status %s', (statusId, names) => {
    renderActions(statusId)
    expect(buttonNames()).toEqual(names)
  })

  it('offers only View to a user who may not change invoices', () => {
    access.can = false
    for (const statusId of [DRAFT_STATUS_ID, SENT_STATUS_ID, PAID_STATUS_ID]) {
      const { unmount } = renderActions(statusId)
      expect(buttonNames()).toEqual(['View'])
      unmount()
    }
  })

  it('leaves out View on the View page and shows the button text', () => {
    renderActions(SENT_STATUS_ID, { hideView: true, withLabels: true })
    expect(buttonNames()).toEqual(['Mark paid', 'Void'])
    expect(screen.getByRole('button', { name: 'Mark paid' })).toHaveTextContent('Mark paid')
  })

  it('opens the invoice page and the edit page', async () => {
    renderActions(DRAFT_STATUS_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/invoices/edit/i1')
    await userEvent.click(screen.getByRole('button', { name: 'View' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/invoices/show/i1')
  })

  it('opens the mark paid form', async () => {
    renderActions(SENT_STATUS_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    expect(screen.getByText('Mark paid form for TT-20261201-01')).toBeInTheDocument()
  })

  it('opens the void form for a draft or a sent invoice', async () => {
    renderActions(DRAFT_STATUS_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Void' }))
    expect(screen.getByText('Void form for TT-20261201-01')).toBeInTheDocument()
  })

  it('never offers Delete, whatever the status', () => {
    for (const statusId of [DRAFT_STATUS_ID, SENT_STATUS_ID, PAID_STATUS_ID, VOID_STATUS_ID]) {
      const { unmount } = renderActions(statusId)
      expect(screen.queryByRole('button', { name: /delete/i })).toBeNull()
      unmount()
    }
  })

  it('asks before unmarking paid, then sends the status seen', async () => {
    renderActions(PAID_STATUS_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Unmark paid' }))
    const options = confirm.mock.calls[0]?.[0]
    expect(options?.title).toBe('Unmark TT-20261201-01 as paid?')
    await options?.onOk?.()
    expect(mutateAsync).toHaveBeenCalledWith({ invoiceId: 'i1', expectedStatusId: PAID_STATUS_ID })
    expect(messageSuccess).toHaveBeenCalledWith('Invoice TT-20261201-01 is Sent again')
  })

  it('shows the database message when unmarking is refused', async () => {
    mutateAsync.mockRejectedValue(new Error('That invoice was changed by someone else'))
    renderActions(PAID_STATUS_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Unmark paid' }))
    await confirm.mock.calls[0]?.[0].onOk?.()
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('That invoice was changed by someone else')
    })
  })
})
