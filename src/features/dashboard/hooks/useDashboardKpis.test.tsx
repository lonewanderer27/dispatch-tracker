import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardKpis } from '@/features/dashboard/hooks/useDashboardKpis'

const getDashboardKpis = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardKpis', () => ({
  getDashboardKpis: (...args: unknown[]) => getDashboardKpis(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardKpis', () => {
  it('fetches dashboard KPIs with date range and timeZone', async () => {
    getDashboardKpis.mockResolvedValue({ invoiced_revenue: 1200 })
    const { result } = renderHook(
      () => useDashboardKpis('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(getDashboardKpis).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
