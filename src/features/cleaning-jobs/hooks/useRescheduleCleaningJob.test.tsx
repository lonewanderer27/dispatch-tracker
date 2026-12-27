import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { act } from 'react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRescheduleCleaningJob } from '@/features/cleaning-jobs/hooks/useRescheduleCleaningJob'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const invalidateResource = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidateResource,
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { wrapper, invalidate }
}

const input = {
  sourceJobId: 'j-cancelled',
  schedule: '2027-01-10T16:00:00.000Z',
  timeZone: 'UTC',
}

describe('useRescheduleCleaningJob', () => {
  beforeEach(() => {
    rpc.mockReset()
    invalidateResource.mockReset()
    invalidateResource.mockResolvedValue(undefined)
  })

  it('calls reschedule_cancelled_cleaning_job and invalidates cleaning job queries', async () => {
    rpc.mockResolvedValue({ data: 'j-new', error: null })
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useRescheduleCleaningJob(), { wrapper })
    let createdId: string | undefined
    await act(async () => {
      createdId = await result.current.mutateAsync(input)
    })
    expect(createdId).toBe('j-new')
    expect(rpc).toHaveBeenCalledWith('reschedule_cancelled_cleaning_job', {
      p_source_job_id: 'j-cancelled',
      p_schedule: '2027-01-10T16:00:00.000Z',
      p_time_zone: 'UTC',
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
    expect(invalidateResource).toHaveBeenCalledWith({
      resource: 'cleaning_jobs',
      invalidates: ['list', 'detail'],
    })
  })

  it('reports errors and skips invalidation when the RPC fails', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'already rescheduled' } })
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useRescheduleCleaningJob(), { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync(input)).rejects.toThrow('already rescheduled')
    })
    await waitFor(() => {
      expect(result.current.error?.message).toBe('already rescheduled')
    })
    expect(invalidate).not.toHaveBeenCalled()
    expect(invalidateResource).not.toHaveBeenCalled()
  })
})
