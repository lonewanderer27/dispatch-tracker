import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardReceivablesAging } from '@/features/dashboard/hooks/useDashboardReceivablesAging'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardReceivablesAging', () => ({
  getDashboardReceivablesAging: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardReceivablesAging', () => {
  it('calls getDashboardReceivablesAging', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(() => useDashboardReceivablesAging('America/Edmonton'), {
      wrapper,
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, 'America/Edmonton')
  })
})
