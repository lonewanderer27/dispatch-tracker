import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCleanersHours } from '@/features/cleaning-jobs/hooks/useCleanersHours'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return wrapper
}

beforeEach(() => {
  rpc.mockReset()
})

describe('useCleanersHours', () => {
  it('calls get_cleaners_hours when dateFrom, dateTo, and enabled are set', async () => {
    const rows = [
      {
        cleaner_id: 'c1',
        hours_by_status: { Booked: 12, Confirmed: 0, 'In Progress': 0, Done: 0 },
        utilization: 70,
      },
    ]
    rpc.mockResolvedValue({ data: rows, error: null })
    const { result } = renderHook(
      () => useCleanersHours('2026-12-21', '2026-12-27', 'America/Edmonton'),
      { wrapper: setup() },
    )
    await waitFor(() => {
      expect(result.current.data).toEqual(rows)
    })
    expect(rpc).toHaveBeenCalledWith('get_cleaners_hours', {
      p_date_from: '2026-12-21',
      p_date_to: '2026-12-27',
      p_time_zone: 'America/Edmonton',
    })
  })

  it('forwards cleaningStatusIds when provided', async () => {
    const rows = [
      {
        cleaner_id: 'c1',
        hours_by_status: { Booked: 6, Confirmed: 0, 'In Progress': 0, Done: 0 },
        utilization: 85,
      },
    ]
    rpc.mockResolvedValue({ data: rows, error: null })
    const { result } = renderHook(
      () => useCleanersHours('2026-12-21', '2026-12-27', 'America/Edmonton', true, ['s1']),
      { wrapper: setup() },
    )
    await waitFor(() => {
      expect(result.current.data).toEqual(rows)
    })
    expect(rpc).toHaveBeenCalledWith('get_cleaners_hours', {
      p_date_from: '2026-12-21',
      p_date_to: '2026-12-27',
      p_time_zone: 'America/Edmonton',
      p_cleaning_status_ids: ['s1'],
    })
  })

  it('does nothing without a date range or when disabled', () => {
    renderHook(() => useCleanersHours(undefined, undefined, 'America/Edmonton'), {
      wrapper: setup(),
    })
    renderHook(() => useCleanersHours('2026-12-21', '2026-12-27', 'America/Edmonton', false), {
      wrapper: setup(),
    })
    expect(rpc).not.toHaveBeenCalled()
  })
})
