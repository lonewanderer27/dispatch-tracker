import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardInvoicedVsCollected } from '@/features/dashboard/hooks/useDashboardInvoicedVsCollected'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardInvoicedVsCollected', () => ({
  getDashboardInvoicedVsCollected: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardInvoicedVsCollected', () => {
  it('calls getDashboardInvoicedVsCollected', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardInvoicedVsCollected('2026-12-01', '2026-12-31'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, { dateFrom: '2026-12-01', dateTo: '2026-12-31' })
  })
})
