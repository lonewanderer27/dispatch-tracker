import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'

const useQuery = vi.fn()
const getClientProperties = vi.fn()

vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: unknown) => useQuery(options) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/clients/api/getClientProperties', () => ({
  getClientProperties: (...args: unknown[]) => getClientProperties(...args) as unknown,
}))

interface QueryOptions {
  queryKey: unknown
  enabled: boolean
  queryFn: () => unknown
}

describe('useClientProperties', () => {
  it('loads the properties of the given clients', () => {
    const rows = [{ id: 'p1' }]
    useQuery.mockReturnValue({ data: rows, isSuccess: true, error: null })
    const { result } = renderHook(() => useClientProperties(['c1']))
    expect(result.current).toEqual({ properties: rows, isLoaded: true, error: null })
    const options = useQuery.mock.lastCall?.[0] as QueryOptions
    expect(options.queryKey).toEqual(['client-properties', 'c1'])
    expect(options.enabled).toBe(true)
    void options.queryFn()
    expect(getClientProperties).toHaveBeenCalledWith({ tag: 'client' }, ['c1'])
  })

  it('does not load without a client id', () => {
    useQuery.mockReturnValue({ data: undefined, isSuccess: false, error: null })
    const { result } = renderHook(() => useClientProperties([]))
    expect(result.current).toEqual({ properties: [], isLoaded: false, error: null })
    expect((useQuery.mock.lastCall?.[0] as QueryOptions).enabled).toBe(false)
  })
})
