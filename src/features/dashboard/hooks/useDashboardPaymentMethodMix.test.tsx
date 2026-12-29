import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardPaymentMethodMix } from '@/features/dashboard/hooks/useDashboardPaymentMethodMix'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardPaymentMethodMix', () => ({
  getDashboardPaymentMethodMix: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardPaymentMethodMix', () => {
  it('calls getDashboardPaymentMethodMix', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(() => useDashboardPaymentMethodMix('2026-12-01', '2026-12-31'), {
      wrapper,
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, { dateFrom: '2026-12-01', dateTo: '2026-12-31' })
  })
})
