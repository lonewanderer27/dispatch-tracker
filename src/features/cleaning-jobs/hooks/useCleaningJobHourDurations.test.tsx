import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchCleaningJobHourDurations } from '@/features/cleaning-jobs/api/fetchCleaningJobHourDurations'
import { useCleaningJobHourDurations } from '@/features/cleaning-jobs/hooks/useCleaningJobHourDurations'

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/cleaning-jobs/api/fetchCleaningJobHourDurations', () => ({
  fetchCleaningJobHourDurations: vi.fn(),
}))

function wrapperFor(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

beforeEach(() => {
  vi.mocked(fetchCleaningJobHourDurations).mockReset()
})

describe('useCleaningJobHourDurations', () => {
  it('loads hour extension history when enabled with a job id', async () => {
    const rows = [
      {
        id: 'd1',
        cleaning_job_id: 'j1',
        new_hours: 5.5,
        reason: 'Heavy buildup',
        changed_by: null,
        created_at: '2026-12-26T15:00:00Z',
      },
    ]
    vi.mocked(fetchCleaningJobHourDurations).mockResolvedValue(rows)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    const { result } = renderHook(() => useCleaningJobHourDurations('j1', true), {
      wrapper: wrapperFor(queryClient),
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(result.current.data).toEqual(rows)
    expect(fetchCleaningJobHourDurations).toHaveBeenCalledWith({}, 'j1')
  })

  it('does not fetch when job id is missing or disabled', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    renderHook(() => useCleaningJobHourDurations(undefined, true), {
      wrapper: wrapperFor(queryClient),
    })
    renderHook(() => useCleaningJobHourDurations('j1', false), {
      wrapper: wrapperFor(queryClient),
    })
    expect(fetchCleaningJobHourDurations).not.toHaveBeenCalled()
  })
})
