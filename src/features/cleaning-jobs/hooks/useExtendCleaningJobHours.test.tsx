import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { extendCleaningJobHours } from '@/features/cleaning-jobs/api/extendCleaningJobHours'
import { useExtendCleaningJobHours } from '@/features/cleaning-jobs/hooks/useExtendCleaningJobHours'

const invalidate = vi.fn().mockResolvedValue(undefined)

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@refinedev/core', () => ({ useInvalidate: () => invalidate }))
vi.mock('@/features/cleaning-jobs/api/extendCleaningJobHours', () => ({
  extendCleaningJobHours: vi.fn(),
}))

beforeEach(() => {
  invalidate.mockClear()
  vi.mocked(extendCleaningJobHours).mockReset()
})

describe('useExtendCleaningJobHours', () => {
  it('calls extendCleaningJobHours and invalidates cleaning job caches on success', async () => {
    vi.mocked(extendCleaningJobHours).mockResolvedValue('ext-1')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )

    const { result } = renderHook(() => useExtendCleaningJobHours(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({
        jobId: 'j1',
        extendBy: 2,
        reason: 'Heavy buildup',
        expectedHours: 4,
      })
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(extendCleaningJobHours).toHaveBeenCalledWith(
      {},
      { jobId: 'j1', extendBy: 2, reason: 'Heavy buildup', expectedHours: 4 },
    )
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
    expect(invalidate).toHaveBeenCalledWith({
      resource: 'cleaning_jobs',
      invalidates: ['list', 'detail'],
    })
  })
})
