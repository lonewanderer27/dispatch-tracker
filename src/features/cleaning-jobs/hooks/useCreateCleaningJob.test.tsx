import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useCreateCleaningJob } from '@/features/cleaning-jobs/hooks/useCreateCleaningJob'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

const payload: CreateCleaningJobPayload = {
  schedule: '2026-12-01T16:00:00.000Z',
  company_id: 'co1',
  cleaning_type_ids: ['ct1'],
  hours: 3,
  total_rate: 150,
  notes: null,
  pets: null,
  cleaner_ids: [],
  client: { id: 'cl1' },
  contact: { id: 'k1' },
  property: { id: 'p1' },
}

describe('useCreateCleaningJob', () => {
  it('saves the job and refreshes the cached job lists', async () => {
    rpc.mockResolvedValue({ data: 'job-2', error: null })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useCreateCleaningJob(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(payload)
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(rpc).toHaveBeenCalledWith('create_cleaning_job', { p_payload: payload })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
  })

  it('reports the error and does not refresh the lists when the save fails', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: 'new row violates row-level security policy' },
    })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useCreateCleaningJob(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(payload).catch(() => undefined)
    })

    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })
    expect(result.current.error?.message).toBe('new row violates row-level security policy')
    expect(invalidate).not.toHaveBeenCalled()
  })
})
