import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardUrlQuery } from '@/features/dashboard/hooks/useDashboardUrlQuery'

vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'America/Edmonton', isLoaded: true }),
}))

function wrapper({ children }: { children: ReactNode }) {
  return <MemoryRouter initialEntries={['/?period=this_week']}>{children}</MemoryRouter>
}

describe('useDashboardUrlQuery', () => {
  it('reads period from URL and updates URL when setQuery is called', () => {
    const { result } = renderHook(() => useDashboardUrlQuery(), { wrapper })
    expect(result.current.query.period).toBe('this_week')
    expect(result.current.timeZone).toBe('America/Edmonton')

    act(() => {
      result.current.setQuery({ period: 'last_3_months', dateFrom: null, dateTo: null })
    })
    expect(result.current.query.period).toBe('last_3_months')
  })
})
