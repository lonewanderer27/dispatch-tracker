import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fetchInvoicesForCleaningJobs,
  type ExistingJobInvoice,
} from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { fetchPostDoneJobContext } from '@/shared/post-done-checks/fetchPostDoneJobContext'
import type { PostDoneJobContext } from '@/shared/post-done-checks/postDoneTypes'
import { usePostDoneChecks } from '@/shared/post-done-checks/usePostDoneChecks'

const perms = vi.hoisted(() => ({ createJob: true, createInvoice: true }))
const navigate = vi.fn()
const messageError = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/post-done-checks/fetchPostDoneJobContext', () => ({
  fetchPostDoneJobContext: vi.fn(),
}))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: vi.fn(),
}))
vi.mock('@/shared/invoice-prefill/useJobInvoicePrefillOptions', () => ({
  useJobInvoicePrefillOptions: () => ({
    isLoaded: true,
    userCompanyId: 'b0000000-0000-0000-0000-000000000001',
    worksForCompanyIds: [],
  }),
}))
vi.mock('@refinedev/core', () => ({
  useCan: ({ resource }: { resource: string }) => ({
    data: { can: resource === 'invoices' ? perms.createInvoice : perms.createJob },
  }),
}))
vi.mock('react-router', () => ({
  useNavigate: () => navigate,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    App: {
      ...antd.App,
      useApp: () => ({ message: { error: messageError } }),
    },
  }
})

const wrapper = ({ children }: { children: ReactNode }) => <>{children}</>

const JOB_ID = 'e3000000-0000-0000-0000-000000000001'
const CLIENT_ID = 'e1000000-0000-0000-0000-000000000004'
const COMPANY_ID = 'b0000000-0000-0000-0000-000000000001'

function jobContext(overrides: Partial<PostDoneJobContext> = {}): PostDoneJobContext {
  return {
    id: JOB_ID,
    company_id: COMPANY_ID,
    client_id: CLIENT_ID,
    client_name: 'Ada',
    address: '12 Maple Ridge',
    description: 'Deep clean',
    total_rate: 150,
    schedule: '2026-01-10T09:00:00Z',
    cleaning_types: [{ name: 'Deep' }],
    recurring: {
      id: 'r1',
      cleaning_job_id: JOB_ID,
      recurring_type_id: 'rt-w',
      effective_period: null,
      next_cleaning_job_id: null,
      recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
      cleaning_jobs: { id: JOB_ID, schedule: '2026-01-10T09:00:00Z', clients: { name: 'Ada' } },
    },
    ...overrides,
  }
}

const SENT_INVOICE: ExistingJobInvoice = {
  id: 'f1000000-0000-0000-0000-000000000001',
  invoice_number: 'TT-20260110-01',
  invoice_date: '2026-01-10',
  due_date: null,
  bill_to_name: 'Ada',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 150,
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
  cleaning_job_ids: [JOB_ID],
  total_job_count: 1,
}

const DRAFT_INVOICE: ExistingJobInvoice = {
  ...SENT_INVOICE,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
}

describe('usePostDoneChecks', () => {
  beforeEach(() => {
    vi.mocked(fetchPostDoneJobContext).mockReset()
    vi.mocked(fetchInvoicesForCleaningJobs).mockReset()
    vi.mocked(fetchInvoicesForCleaningJobs).mockResolvedValue([])
    navigate.mockReset()
    messageError.mockReset()
    perms.createJob = true
    perms.createInvoice = true
  })

  it('calls onComplete immediately when neither invoice nor schedule check applies', async () => {
    vi.mocked(fetchPostDoneJobContext).mockResolvedValueOnce(jobContext({ recurring: null }))
    vi.mocked(fetchInvoicesForCleaningJobs).mockResolvedValueOnce([SENT_INVOICE])
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks(JOB_ID, { onComplete })
    })

    expect(result.current.modalProps.state).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('opens with both invoice and schedule steps and builds prefilled invoiceUrl', async () => {
    vi.mocked(fetchPostDoneJobContext).mockResolvedValueOnce(jobContext())
    vi.mocked(fetchInvoicesForCleaningJobs).mockResolvedValueOnce([DRAFT_INVOICE])
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks(JOB_ID, { onComplete })
    })

    expect(result.current.modalProps.state?.steps).toEqual(['invoice', 'schedule'])
    expect(result.current.modalProps.state?.existingInvoices).toEqual([DRAFT_INVOICE])
    expect(result.current.modalProps.invoiceUrl).toContain(`/invoices/create?issuer=${COMPANY_ID}`)
    expect(onComplete).not.toHaveBeenCalled()

    act(() => {
      result.current.modalProps.onDismiss()
    })
    expect(result.current.modalProps.state).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('skips invoice check when user lacks permission and navigates cleanly on invoice/edit action', async () => {
    perms.createInvoice = false
    vi.mocked(fetchPostDoneJobContext).mockResolvedValueOnce(jobContext())
    const onComplete = vi.fn()
    const onNavigate = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks(JOB_ID, { onComplete, onNavigate })
    })

    expect(fetchInvoicesForCleaningJobs).not.toHaveBeenCalled()
    expect(result.current.modalProps.state?.steps).toEqual(['schedule'])

    act(() => {
      result.current.modalProps.onNavigateToInvoice('/invoices/create?jobs=j1')
    })

    expect(result.current.modalProps.state).toBeNull()
    expect(onNavigate).toHaveBeenCalledTimes(1)
    expect(onComplete).not.toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith('/invoices/create?jobs=j1')
  })

  it('shows an error message and calls onComplete when fetching job context fails', async () => {
    vi.mocked(fetchPostDoneJobContext).mockRejectedValueOnce(new Error('network error'))
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks(JOB_ID, { onComplete })
    })

    expect(messageError).toHaveBeenCalledWith('network error')
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(result.current.modalProps.state).toBeNull()
  })
})
