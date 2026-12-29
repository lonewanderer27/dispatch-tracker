import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardJobsWeekByStatus } from '@/features/dashboard/hooks/useDashboardJobsWeekByStatus'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardJobsWeekByStatus', () => ({
  getDashboardJobsWeekByStatus: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardJobsWeekByStatus', () => {
  it('calls getDashboardJobsWeekByStatus', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(() => useDashboardJobsWeekByStatus('America/Edmonton'), {
      wrapper,
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, 'America/Edmonton')
  })
})
