import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useClientFilterSelect } from '@/shared/client-select/useClientFilterSelect'

const useInfiniteList = vi.fn()
const useList = vi.fn()
const fetchNextPage = vi.fn()

vi.mock('@refinedev/core', () => ({
  useInfiniteList: (opts: unknown) => useInfiniteList(opts) as unknown,
  useList: (opts: unknown) => useList(opts) as unknown,
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  useInfiniteList.mockReturnValue({
    query: {
      data: { pages: [{ data: [{ id: 'c1', name: 'Alice' }] }] },
      isFetching: false,
      hasNextPage: true,
      isFetchingNextPage: false,
      fetchNextPage,
    },
  })
  useList.mockReturnValue({ result: { data: [] } })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useClientFilterSelect', () => {
  it('loads paginated clients with id, name select and liveMode off', () => {
    const { result } = renderHook(() => useClientFilterSelect([], true))
    expect(result.current.options).toEqual([{ value: 'c1', label: 'Alice' }])
    expect(useInfiniteList).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'clients',
        pagination: { pageSize: 25 },
        meta: { select: 'id, name' },
        liveMode: 'off',
        queryOptions: { enabled: true },
      }),
    )
  })

  it('resolves URL-selected IDs missing from loaded pages via an in query', () => {
    useList.mockReturnValue({ result: { data: [{ id: 'c99', name: 'Zara' }] } })
    const { result } = renderHook(() => useClientFilterSelect(['c99'], false))

    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'clients',
        filters: [{ field: 'id', operator: 'in', value: ['c99'] }],
        meta: { select: 'id, name' },
        liveMode: 'off',
        queryOptions: { enabled: true },
      }),
    )
    expect(result.current.labelMap.get('c99')).toBe('Zara')
    expect(result.current.options).toEqual([
      { value: 'c99', label: 'Zara' },
      { value: 'c1', label: 'Alice' },
    ])
  })

  it('debounces search text before passing contains filter to useInfiniteList', () => {
    const { result } = renderHook(() => useClientFilterSelect([], true))
    act(() => {
      result.current.selectProps.onSearch('  bob ')
    })
    expect(useInfiniteList).toHaveBeenLastCalledWith(expect.objectContaining({ filters: [] }))
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(useInfiniteList).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filters: [{ field: 'name', operator: 'contains', value: 'bob' }],
      }),
    )
  })
})
