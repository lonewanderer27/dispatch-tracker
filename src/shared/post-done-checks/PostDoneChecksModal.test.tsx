import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { PostDoneChecksModal } from '@/shared/post-done-checks/PostDoneChecksModal'
import type { PostDoneCheckState } from '@/shared/post-done-checks/postDoneTypes'
import { scheduleNextCleaningJob } from '@/shared/recurring-job/scheduleNextJob'

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/recurring-job/scheduleNextJob', () => ({
  scheduleNextCleaningJob: vi.fn(),
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => vi.fn(),
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
    }: {
      id?: string
      value?: Dayjs
      onChange?: (next: Dayjs | null) => void
    }) => (
      <input
        id={id}
        value={value ? value.format('YYYY-MM-DD HH:mm') : ''}
        onChange={(event) => {
          onChange?.(event.target.value ? dayjs(event.target.value) : null)
        }}
      />
    ),
  }
})

const DRAFT_ID = 'f1000000-0000-0000-0000-000000000001'
const DRAFT_INVOICE: ExistingJobInvoice = {
  id: DRAFT_ID,
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: null,
  bill_to_name: 'Marlow Fenwick',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 180,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
  cleaning_job_ids: ['j1'],
  total_job_count: 1,
}

function makeState(overrides: Partial<PostDoneCheckState> = {}): PostDoneCheckState {
  return {
    job: {
      id: 'j1',
      company_id: 'co1',
      client_id: 'c1',
      client_name: 'Marlow Fenwick',
      address: '12 Maple Ridge',
      description: 'Weekly clean',
      total_rate: 180,
      schedule: '2026-12-20T16:00:00Z',
      cleaning_types: [{ name: 'Standard' }],
      recurring: {
        id: 'r1',
        cleaning_job_id: 'j1',
        recurring_type_id: 'rt-w',
        effective_period: '[2026-12-01,2027-03-31]',
        next_cleaning_job_id: null,
        recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
        cleaning_jobs: {
          id: 'j1',
          schedule: '2026-12-20T16:00:00Z',
          clients: { name: 'Marlow Fenwick' },
        },
      },
    },
    existingInvoices: [],
    steps: ['invoice', 'schedule'],
    ...overrides,
  }
}

describe('PostDoneChecksModal', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date('2026-12-21T12:00:00.000Z'))
    vi.mocked(scheduleNextCleaningJob).mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays closed when state is null', () => {
    render(
      <MemoryRouter>
        <PostDoneChecksModal
          state={null}
          timeZone="UTC"
          canSchedule
          invoiceUrl={null}
          onDismiss={vi.fn()}
          onNavigateToInvoice={vi.fn()}
          onEditNextJobNavigate={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('navigates directly to invoice on single-step invoice flow and appends replaceDrafts for drafts', async () => {
    const onNavigateToInvoice = vi.fn()
    render(
      <MemoryRouter>
        <PostDoneChecksModal
          state={makeState({
            job: { ...makeState().job, recurring: null },
            existingInvoices: [DRAFT_INVOICE],
            steps: ['invoice'],
          })}
          timeZone="UTC"
          canSchedule
          invoiceUrl="/invoices/create?jobs=j1"
          onDismiss={vi.fn()}
          onNavigateToInvoice={onNavigateToInvoice}
          onEditNextJobNavigate={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('dialog', { name: 'Next Steps' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Void draft & generate invoice/i }))

    expect(onNavigateToInvoice).toHaveBeenCalledWith(
      `/invoices/create?jobs=j1&replaceDrafts=${DRAFT_ID}&replaceDraftNumbers=TT-20261201-01`,
    )
  })

  it('shows stepper with both steps, queues invoice into Step 2, schedules next clean, and continues to invoice', async () => {
    vi.mocked(scheduleNextCleaningJob).mockResolvedValueOnce('j2')
    const onNavigateToInvoice = vi.fn()

    render(
      <MemoryRouter>
        <PostDoneChecksModal
          state={makeState()}
          timeZone="UTC"
          canSchedule
          invoiceUrl="/invoices/create?jobs=j1"
          onDismiss={vi.fn()}
          onNavigateToInvoice={onNavigateToInvoice}
          onEditNextJobNavigate={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('Generate invoice')).toBeInTheDocument()
    expect(screen.getByText('Schedule next clean')).toBeInTheDocument()
    expect(screen.getByText('Marlow Fenwick')).toBeInTheDocument()
    expect(screen.getByText('Weekly')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Yes, generate invoice/i }))

    expect(screen.getByText('Queued')).toBeInTheDocument()
    expect(
      screen.getByText(/Invoice creation is queued — you will be taken to the invoice form/i),
    ).toBeInTheDocument()
    expect(onNavigateToInvoice).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/i }))
    expect(await screen.findByText('Next cleaning job scheduled.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Continue to invoice/i }))
    expect(onNavigateToInvoice).toHaveBeenCalledWith('/invoices/create?jobs=j1')
  })

  it('allows skipping Step 1, going Back from Step 2, and dismissing the modal', async () => {
    const onDismiss = vi.fn()
    render(
      <MemoryRouter>
        <PostDoneChecksModal
          state={makeState()}
          timeZone="UTC"
          canSchedule
          invoiceUrl="/invoices/create?jobs=j1"
          onDismiss={onDismiss}
          onNavigateToInvoice={vi.fn()}
          onEditNextJobNavigate={vi.fn()}
        />
      </MemoryRouter>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByText('Skipped')).toBeInTheDocument()
    expect(screen.getByLabelText('Next date and time')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(
      screen.getByText('Do you want to generate an invoice for this cleaning job?'),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})
