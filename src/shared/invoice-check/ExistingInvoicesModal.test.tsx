import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'

const DRAFT_1: ExistingJobInvoice = {
  id: 'f1000000-0000-0000-0000-000000000001',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: '2026-12-15',
  bill_to_name: 'Xavier Ashby',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 150,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
  cleaning_job_ids: ['j1'],
  total_job_count: 1,
}

const DRAFT_2: ExistingJobInvoice = {
  ...DRAFT_1,
  id: 'f1000000-0000-0000-0000-000000000002',
  invoice_number: 'TT-20261202-01',
  invoice_date: '2026-12-02',
  total: 250,
  cleaning_job_ids: ['j1', 'j2'],
  total_job_count: 3,
}

const SENT_1: ExistingJobInvoice = {
  ...DRAFT_1,
  id: 'f1000000-0000-0000-0000-000000000003',
  invoice_number: 'TT-20261203-01',
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
}

describe('ExistingInvoicesModal', () => {
  it('stays closed when invoices is null or empty', () => {
    const { rerender } = render(
      <MemoryRouter>
        <ExistingInvoicesModal invoices={null} onClose={vi.fn()} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()

    rerender(
      <MemoryRouter>
        <ExistingInvoicesModal invoices={[]} onClose={vi.fn()} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('warns that continuing creates a single invoice, voids drafts, and warns about outside jobs', async () => {
    const onClose = vi.fn()
    const onProceedAnyway = vi.fn()
    render(
      <MemoryRouter>
        <ExistingInvoicesModal
          invoices={[DRAFT_1, DRAFT_2]}
          checkedJobCount={2}
          jobLabels={{ j1: 'Dec 1 Clean', j2: 'Dec 2 Clean' }}
          onClose={onClose}
          onProceedAnyway={onProceedAnyway}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('dialog', { name: 'Existing invoices found' })).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'TT-20261201-01' })
    expect(link).toHaveAttribute('href', `/invoices/show/${DRAFT_1.id}`)
    expect(link).toHaveAttribute('target', '_blank')
    expect(
      screen.getByText(/create a single invoice covering all selected cleaning jobs/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/void the existing draft invoice/i)).toBeInTheDocument()
    expect(screen.getByText(/\+ 1 other job on this draft/i)).toBeInTheDocument()
    expect(screen.getAllByText('Dec 1 Clean').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Dec 2 Clean')).toBeInTheDocument()
    expect(screen.getByText('$150.00')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Void drafts & continue' }))
    expect(onProceedAnyway).toHaveBeenCalledTimes(1)

    const closeButton = screen.getAllByRole('button', { name: 'Close' }).at(-1)
    if (!closeButton) throw new Error('missing Close button')
    await userEvent.click(closeButton)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('offers Edit existing draft for a single draft match', () => {
    render(
      <MemoryRouter>
        <ExistingInvoicesModal
          invoices={[DRAFT_1]}
          checkedJobCount={1}
          onClose={vi.fn()}
          onProceedAnyway={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Edit existing draft' })).toHaveAttribute(
      'href',
      `/invoices/edit/${DRAFT_1.id}`,
    )
    expect(screen.getByRole('button', { name: 'Void draft & continue' })).toBeInTheDocument()
  })

  it('blocks invoice creation when Sent matches all jobs, or offers Exclude when jobs remain', async () => {
    const onExclude = vi.fn()
    const { rerender } = render(
      <MemoryRouter>
        <ExistingInvoicesModal
          invoices={[DRAFT_1, SENT_1]}
          checkedJobCount={2}
          remainingJobCount={0}
          jobLabels={{ j1: 'Dec 1 Clean', j2: 'Dec 2 Clean' }}
          onClose={vi.fn()}
          onProceedAnyway={vi.fn()}
          onExcludeSentAndProceed={onExclude}
        />
      </MemoryRouter>,
    )

    expect(
      screen.getByText('Cannot create invoice: an existing invoice has already been sent'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Void/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Exclude/i })).toBeNull()

    rerender(
      <MemoryRouter>
        <ExistingInvoicesModal
          invoices={[SENT_1]}
          checkedJobCount={3}
          remainingJobCount={2}
          jobLabels={{ j1: 'Dec 1 Clean', j2: 'Dec 2 Clean', j3: 'Dec 3 Clean' }}
          onClose={vi.fn()}
          onProceedAnyway={vi.fn()}
          onExcludeSentAndProceed={onExclude}
        />
      </MemoryRouter>,
    )

    const excludeBtn = screen.getByRole('button', {
      name: 'Exclude Sent/Paid jobs & continue (2 remaining)',
    })
    await userEvent.click(excludeBtn)
    expect(onExclude).toHaveBeenCalledTimes(1)
  })
})
