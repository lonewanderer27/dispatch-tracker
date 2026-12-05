import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { act } from 'react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSetClientPreferredCleaner } from '@/features/cleaning-jobs/hooks/useSetClientPreferredCleaner'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const invalidate = vi.fn()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))
vi.mock('@refinedev/core', () => ({ useInvalidate: () => invalidate }))

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
)
const input = { clientId: 'cl1', cleanerId: 'k1', preferred: true }

beforeEach(() => {
  rpc.mockReset()
  invalidate.mockReset()
})

describe('useSetClientPreferredCleaner', () => {
  it('calls set_client_preferred_cleaner and reloads the preferred cleaners', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    const { result } = renderHook(() => useSetClientPreferredCleaner(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync(input)
    })
    expect(rpc).toHaveBeenCalledWith('set_client_preferred_cleaner', {
      p_client_id: 'cl1',
      p_cleaner_id: 'k1',
      p_preferred: true,
    })
    expect(invalidate).toHaveBeenCalledWith({
      resource: 'preferred_cleaners',
      invalidates: ['list'],
    })
  })

  it('reports the database message and does not reload when refused', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'no permission' } })
    const { result } = renderHook(() => useSetClientPreferredCleaner(), { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync(input)).rejects.toThrow('no permission')
    })
    await waitFor(() => {
      expect(result.current.error?.message).toBe('no permission')
    })
    expect(invalidate).not.toHaveBeenCalled()
  })
})
