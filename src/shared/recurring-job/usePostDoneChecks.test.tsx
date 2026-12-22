import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchRecurringJobForScheduleCheck } from '@/shared/recurring-job/fetchRecurringJobForScheduleCheck'
import type { RecurringJobCheckRecord } from '@/shared/recurring-job/recurringTypes'
import { usePostDoneChecks } from '@/shared/recurring-job/usePostDoneChecks'

const canCreate = vi.hoisted(() => ({ value: true }))
const messageError = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/recurring-job/fetchRecurringJobForScheduleCheck', () => ({
  fetchRecurringJobForScheduleCheck: vi.fn(),
}))
vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: canCreate.value } }),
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

function recurringRecord(
  overrides: Partial<RecurringJobCheckRecord> = {},
): RecurringJobCheckRecord {
  return {
    id: 'r1',
    cleaning_job_id: 'j1',
    recurring_type_id: 'rt-w',
    effective_period: null,
    next_cleaning_job_id: null,
    recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
    cleaning_jobs: { id: 'j1', schedule: '2026-01-10T09:00:00Z', clients: { name: 'Ada' } },
    ...overrides,
  }
}

describe('usePostDoneChecks', () => {
  beforeEach(() => {
    vi.mocked(fetchRecurringJobForScheduleCheck).mockReset()
    messageError.mockReset()
    canCreate.value = true
  })

  it('calls onComplete immediately when not recurring, already scheduled, or period expired', async () => {
    vi.mocked(fetchRecurringJobForScheduleCheck).mockResolvedValueOnce(null)
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks('j1', { onComplete })
    })
    expect(result.current.modalProps.record).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(1)

    vi.mocked(fetchRecurringJobForScheduleCheck).mockResolvedValueOnce(
      recurringRecord({ next_cleaning_job_id: 'j2' }),
    )
    await act(async () => {
      await result.current.runPostDoneChecks('j1', { onComplete })
    })
    expect(result.current.modalProps.record).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(2)

    vi.mocked(fetchRecurringJobForScheduleCheck).mockResolvedValueOnce(
      recurringRecord({ effective_period: '[2025-01-01,2025-02-01)' }),
    )
    await act(async () => {
      await result.current.runPostDoneChecks('j1', { onComplete })
    })
    expect(result.current.modalProps.record).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(3)
  })

  it('opens modal when recurring job has no next job and delays onComplete until close', async () => {
    const rec = recurringRecord()
    vi.mocked(fetchRecurringJobForScheduleCheck).mockResolvedValueOnce(rec)
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks('j1', { onComplete })
    })

    expect(result.current.modalProps.record).toEqual(rec)
    expect(onComplete).not.toHaveBeenCalled()

    act(() => {
      result.current.modalProps.onClose()
    })

    expect(result.current.modalProps.record).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('calls onNavigate without calling onComplete when navigating from modal', async () => {
    const rec = recurringRecord()
    vi.mocked(fetchRecurringJobForScheduleCheck).mockResolvedValueOnce(rec)
    const onComplete = vi.fn()
    const onNavigate = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks('j1', { onComplete, onNavigate })
    })

    act(() => {
      result.current.modalProps.onEditNavigate?.()
    })

    expect(result.current.modalProps.record).toBeNull()
    expect(onNavigate).toHaveBeenCalledTimes(1)
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('shows an error message and calls onComplete when fetching recurring status fails', async () => {
    vi.mocked(fetchRecurringJobForScheduleCheck).mockRejectedValueOnce(new Error('network error'))
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks('j1', { onComplete })
    })

    expect(messageError).toHaveBeenCalledWith('network error')
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(result.current.modalProps.record).toBeNull()
  })
})
