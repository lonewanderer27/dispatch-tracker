import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { act } from 'react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useCreateClientFeedback } from '@/features/cleaning-jobs/hooks/useCreateClientFeedback'

const create = vi.fn<(...args: unknown[]) => Promise<void>>()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/cleaning-jobs/api/createClientFeedback', () => ({
  createClientFeedback: (...args: unknown[]) => create(...args),
}))

describe('useCreateClientFeedback', () => {
  it('creates the feedback and refreshes the cleaning jobs queries', async () => {
    create.mockResolvedValue(undefined)
    const queryClient = new QueryClient()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useCreateClientFeedback(), { wrapper })
    const input = { cleaningJobId: 'j1', rating: 5, feedback: null }
    await act(async () => {
      await result.current.mutateAsync(input)
    })
    expect(create).toHaveBeenCalledWith({}, input)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
  })
})
