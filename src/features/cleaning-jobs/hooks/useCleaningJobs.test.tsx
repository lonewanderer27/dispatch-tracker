import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useCleaningJobs } from '@/features/cleaning-jobs/hooks/useCleaningJobs'
import { DEFAULT_QUERY } from '@/features/cleaning-jobs/utils/cleaningJobQuery'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return wrapper
}

describe('useCleaningJobs', () => {
  it('calls get_cleaning_jobs and returns the rows and the total', async () => {
    rpc.mockResolvedValue({ data: [{ id: 'j1', total_count: 7 }], error: null })
    const { result } = renderHook(() => useCleaningJobs(DEFAULT_QUERY, 'UTC'), {
      wrapper: setup(),
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(rpc).toHaveBeenCalledWith(
      'get_cleaning_jobs',
      expect.objectContaining({ p_time_zone: 'UTC', p_sort_by: 'schedule' }),
    )
    expect(result.current.data?.total).toBe(7)
  })

  it('does not call the database while disabled', () => {
    renderHook(() => useCleaningJobs(DEFAULT_QUERY, 'UTC', false), { wrapper: setup() })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('asks again when the time zone changes', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    const wrapper = setup()
    const { result, rerender } = renderHook(
      ({ zone }: { zone: string }) => useCleaningJobs(DEFAULT_QUERY, zone),
      { wrapper, initialProps: { zone: 'UTC' } },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    rerender({ zone: 'Australia/Sydney' })
    await waitFor(() => {
      expect(rpc).toHaveBeenCalledTimes(2)
    })
  })
})
