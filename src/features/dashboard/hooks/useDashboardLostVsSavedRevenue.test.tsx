import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardLostVsSavedRevenue } from '@/features/dashboard/hooks/useDashboardLostVsSavedRevenue'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardLostVsSavedRevenue', () => ({
  getDashboardLostVsSavedRevenue: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardLostVsSavedRevenue', () => {
  it('fetches when enabled and skips when disabled', async () => {
    const disabled = renderHook(
      () => useDashboardLostVsSavedRevenue('2026-12-01', '2026-12-31', 'UTC', false),
      { wrapper },
    )
    expect(disabled.result.current.fetchStatus).toBe('idle')
    expect(fn).not.toHaveBeenCalled()

    fn.mockResolvedValue([])
    const enabled = renderHook(
      () => useDashboardLostVsSavedRevenue('2026-12-01', '2026-12-31', 'America/Edmonton', true),
      { wrapper },
    )
    await waitFor(() => {
      expect(enabled.result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
