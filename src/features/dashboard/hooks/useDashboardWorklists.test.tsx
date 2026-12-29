import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardWorklists } from '@/features/dashboard/hooks/useDashboardWorklists'

const getDashboardWorklists = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardWorklists', () => ({
  getDashboardWorklists: (...args: unknown[]) => getDashboardWorklists(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardWorklists', () => {
  it('fetches live worklists with timeZone and limit', async () => {
    getDashboardWorklists.mockResolvedValue({ understaffed_count: 2 })
    const { result } = renderHook(() => useDashboardWorklists('America/Edmonton', 5), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(getDashboardWorklists).toHaveBeenCalledWith({}, 'America/Edmonton', 5)
  })
})
