import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardCleanerUtilization } from '@/features/dashboard/hooks/useDashboardCleanerUtilization'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardCleanerUtilization', () => ({
  getDashboardCleanerUtilization: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardCleanerUtilization', () => {
  it('calls getDashboardCleanerUtilization', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardCleanerUtilization('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
