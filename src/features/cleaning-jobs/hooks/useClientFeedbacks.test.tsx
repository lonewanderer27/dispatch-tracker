import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useClientFeedbacks } from '@/features/cleaning-jobs/hooks/useClientFeedbacks'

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

describe('useClientFeedbacks', () => {
  it('calls get_client_feedbacks_for_cleaning_job_id', async () => {
    const rows = [
      { id: 'f1', rating: 5, feedback: 'Great', created_at: '2026-12-05T10:00:00+00:00' },
    ]
    rpc.mockResolvedValue({ data: rows, error: null })
    const { result } = renderHook(() => useClientFeedbacks('j1'), { wrapper: setup() })
    await waitFor(() => {
      expect(result.current.data).toEqual(rows)
    })
    expect(rpc).toHaveBeenCalledWith('get_client_feedbacks_for_cleaning_job_id', {
      p_cleaning_job_id: 'j1',
    })
  })

  it('does nothing without a job id and reports an error from the database', async () => {
    renderHook(() => useClientFeedbacks(undefined), { wrapper: setup() })
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockResolvedValue({ data: null, error: { message: 'denied' } })
    const { result } = renderHook(() => useClientFeedbacks('j1'), { wrapper: setup() })
    await waitFor(() => {
      expect(result.current.error?.message).toBe('denied')
    })
  })
})
