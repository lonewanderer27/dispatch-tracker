import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useCleanersForCleaningJob } from '@/features/cleaning-jobs/hooks/useCleanersForCleaningJob'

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

describe('useCleanersForCleaningJob', () => {
  it('calls get_cleaners_for_cleaning_job_id', async () => {
    const rows = [{ cleaner_id: 'c1', full_name: 'Zed Adams' }]
    rpc.mockResolvedValue({ data: rows, error: null })
    const { result } = renderHook(() => useCleanersForCleaningJob('j1'), { wrapper: setup() })
    await waitFor(() => {
      expect(result.current.data).toEqual(rows)
    })
    expect(rpc).toHaveBeenCalledWith('get_cleaners_for_cleaning_job_id', {
      p_cleaning_job_id: 'j1',
    })
  })

  it('does nothing without a job id', () => {
    renderHook(() => useCleanersForCleaningJob(undefined), { wrapper: setup() })
    expect(rpc).not.toHaveBeenCalled()
  })
})
