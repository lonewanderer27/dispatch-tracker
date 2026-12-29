import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardBookedHoursVsCapacity } from '@/features/dashboard/hooks/useDashboardBookedHoursVsCapacity'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardBookedHoursVsCapacity', () => ({
  getDashboardBookedHoursVsCapacity: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardBookedHoursVsCapacity', () => {
  it('calls getDashboardBookedHoursVsCapacity', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(() => useDashboardBookedHoursVsCapacity('America/Edmonton'), {
      wrapper,
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, 'America/Edmonton')
  })
})
