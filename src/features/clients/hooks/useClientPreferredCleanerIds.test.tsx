import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useClientPreferredCleanerIds } from '@/features/clients/hooks/useClientPreferredCleanerIds'

const useList = vi.fn()

vi.mock('@refinedev/core', () => ({
  useList: (options: unknown) => useList(options) as unknown,
}))

const amy = { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'Brown' }

describe('useClientPreferredCleanerIds', () => {
  it('returns the saved cleaner ids and cleaners once loaded', () => {
    useList.mockReturnValue({
      result: {
        data: [
          { cleaner_id: 'k1', cleaners: amy },
          { cleaner_id: 'k2', cleaners: null },
        ],
      },
      query: { isSuccess: true },
    })
    const { result } = renderHook(() => useClientPreferredCleanerIds('c1'))
    expect(result.current).toEqual({ ids: ['k1', 'k2'], cleaners: [amy], isLoaded: true })
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'preferred_cleaners',
        filters: [{ field: 'client_id', operator: 'eq', value: 'c1' }],
        queryOptions: { enabled: true },
      }),
    )
  })

  it('does not load before a client id is known', () => {
    useList.mockReturnValue({ result: { data: [] }, query: { isSuccess: false } })
    const { result } = renderHook(() => useClientPreferredCleanerIds(undefined))
    expect(result.current).toEqual({ ids: [], cleaners: [], isLoaded: false })
    expect(useList).toHaveBeenLastCalledWith(
      expect.objectContaining({ queryOptions: { enabled: false }, filters: [] }),
    )
  })
})
