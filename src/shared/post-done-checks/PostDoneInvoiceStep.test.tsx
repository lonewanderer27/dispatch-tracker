import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { PostDoneInvoiceStep } from '@/shared/post-done-checks/PostDoneInvoiceStep'

const DRAFT: ExistingJobInvoice = {
  id: 'f1000000-0000-0000-0000-000000000001',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: null,
  bill_to_name: 'Xavier Ashby',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 150,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
  cleaning_job_ids: ['j1'],
  total_job_count: 1,
}

describe('PostDoneInvoiceStep', () => {
  it('asks to generate an invoice and omits Skip when there is no next step', async () => {
    const onGenerate = vi.fn()
    const onDismiss = vi.fn()
    render(
      <MemoryRouter>
        <PostDoneInvoiceStep
          existingInvoices={[]}
          hasNextStep={false}
          onGenerate={onGenerate}
          onSkip={vi.fn()}
          onDismiss={onDismiss}
        />
      </MemoryRouter>,
    )

    expect(
      screen.getByText('Do you want to generate an invoice for this cleaning job?'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: /Generate invoice/i }))
    expect(onGenerate).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('shows Skip and next-step hint when a schedule step follows', async () => {
    const onSkip = vi.fn()
    render(
      <MemoryRouter>
        <PostDoneInvoiceStep
          existingInvoices={[]}
          hasNextStep
          onGenerate={vi.fn()}
          onSkip={onSkip}
          onDismiss={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('button', { name: /Yes, generate invoice/i })).toBeInTheDocument()
    expect(screen.getByText(/right after the next step/i)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(onSkip).toHaveBeenCalledTimes(1)
  })

  it('renders ExistingInvoicesNotice and Edit existing draft when a draft exists', () => {
    render(
      <MemoryRouter>
        <PostDoneInvoiceStep
          existingInvoices={[DRAFT]}
          hasNextStep
          onGenerate={vi.fn()}
          onSkip={vi.fn()}
          onDismiss={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(
      screen.getByText('An existing draft invoice was found for this cleaning job'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit existing draft' })).toHaveAttribute(
      'href',
      `/invoices/edit/${DRAFT.id}`,
    )
    expect(
      screen.getByRole('button', { name: /Void draft & generate invoice/i }),
    ).toBeInTheDocument()
  })
})
