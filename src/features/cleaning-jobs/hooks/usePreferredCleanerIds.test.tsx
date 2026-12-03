import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePreferredCleanerIds } from '@/features/cleaning-jobs/hooks/usePreferredCleanerIds'

const useList = vi.fn()

vi.mock('@refinedev/core', () => ({ useList: (args: unknown) => useList(args) as unknown }))

beforeEach(() => {
  useList.mockReset()
  useList.mockReturnValue({ result: { data: [{ cleaner_id: 'k1' }, { cleaner_id: 'k2' }] } })
})

describe('usePreferredCleanerIds', () => {
  it("asks for the chosen client's preferred cleaners", () => {
    renderHook(() => usePreferredCleanerIds('cl1'))
    expect(useList).toHaveBeenCalledWith({
      resource: 'preferred_cleaners',
      pagination: { mode: 'off' },
      filters: [{ field: 'client_id', operator: 'eq', value: 'cl1' }],
      meta: { select: 'cleaner_id' },
      queryOptions: { enabled: true },
    })
  })

  it('returns the cleaner ids as a set', () => {
    const { result } = renderHook(() => usePreferredCleanerIds('cl1'))
    expect([...result.current]).toEqual(['k1', 'k2'])
  })

  it('loads nothing and returns an empty set when no client is chosen', () => {
    const { result } = renderHook(() => usePreferredCleanerIds(undefined))
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({ filters: [], queryOptions: { enabled: false } }),
    )
    expect(result.current.size).toBe(0)
  })
})
