import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { act } from 'react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useUpdateClientFeedback } from '@/features/cleaning-jobs/hooks/useUpdateClientFeedback'

const update = vi.fn<(...args: unknown[]) => Promise<void>>()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/cleaning-jobs/api/updateClientFeedback', () => ({
  updateClientFeedback: (...args: unknown[]) => update(...args),
}))

describe('useUpdateClientFeedback', () => {
  it('updates the feedback and refreshes the cleaning jobs queries', async () => {
    update.mockResolvedValue(undefined)
    const queryClient = new QueryClient()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useUpdateClientFeedback(), { wrapper })
    const input = { id: 'f1', rating: 3, feedback: 'ok' }
    await act(async () => {
      await result.current.mutateAsync(input)
    })
    expect(update).toHaveBeenCalledWith({}, input)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
  })
})
