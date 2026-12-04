import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { act } from 'react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useSetCleaningJobCleaningTypes } from '@/features/cleaning-jobs/hooks/useSetCleaningJobCleaningTypes'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { wrapper, invalidate }
}

const input = { jobId: 'j1', expectedTypeIds: ['t1'], typeIds: ['t2'] }

describe('useSetCleaningJobCleaningTypes', () => {
  it('calls set_cleaning_job_cleaning_types and refreshes the cleaning jobs queries', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useSetCleaningJobCleaningTypes(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync(input)
    })
    expect(rpc).toHaveBeenCalledWith('set_cleaning_job_cleaning_types', {
      p_job_id: 'j1',
      p_expected_type_ids: ['t1'],
      p_type_ids: ['t2'],
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
  })

  it('reports the database message and does not refresh when the change is refused', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'changed by someone else' } })
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useSetCleaningJobCleaningTypes(), { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync(input)).rejects.toThrow('changed by someone else')
    })
    await waitFor(() => {
      expect(result.current.error?.message).toBe('changed by someone else')
    })
    expect(invalidate).not.toHaveBeenCalled()
  })
})
