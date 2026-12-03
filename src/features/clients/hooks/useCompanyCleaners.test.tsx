import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useCompanyCleaners } from '@/features/clients/hooks/useCompanyCleaners'

const useList = vi.fn()

vi.mock('@refinedev/core', () => ({
  useList: (options: unknown) => useList(options) as unknown,
}))

const zed = { id: 'k2', first_name: 'Zed', middle_name: null, last_name: 'Adams' }
const amy = { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'Brown' }

describe('useCompanyCleaners', () => {
  it('returns the company cleaners in name order, skipping a link with no cleaner', () => {
    useList.mockReturnValue({
      result: { data: [{ cleaners: zed }, { cleaners: null }, { cleaners: amy }] },
      query: { isSuccess: true },
    })
    const { result } = renderHook(() => useCompanyCleaners('co1'))
    expect(result.current).toEqual({ cleaners: [amy, zed], isLoaded: true })
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'company_cleaners',
        filters: [{ field: 'company_id', operator: 'eq', value: 'co1' }],
        queryOptions: { enabled: true },
      }),
    )
  })

  it('does not load before a company is chosen', () => {
    useList.mockReturnValue({ result: { data: [] }, query: { isSuccess: false } })
    const { result } = renderHook(() => useCompanyCleaners(undefined))
    expect(result.current).toEqual({ cleaners: [], isLoaded: false })
    expect(useList).toHaveBeenLastCalledWith(
      expect.objectContaining({ queryOptions: { enabled: false }, filters: [] }),
    )
  })
})
