import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { useClientUrlQuery } from '@/features/clients/hooks/useClientUrlQuery'
import { DEFAULT_CLIENT_QUERY } from '@/features/clients/utils/clientQuery'

function wrapperAt(url: string) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  }
}

describe('useClientUrlQuery', () => {
  it('reads the query from the URL', () => {
    const { result } = renderHook(() => useClientUrlQuery(), {
      wrapper: wrapperAt('/clients?q=amy&page=2'),
    })
    expect(result.current[0]).toEqual({ ...DEFAULT_CLIENT_QUERY, search: 'amy', page: 2 })
  })

  it('writes a new query into the URL', () => {
    const { result } = renderHook(() => useClientUrlQuery(), { wrapper: wrapperAt('/clients') })
    act(() => {
      result.current[1]({ ...DEFAULT_CLIENT_QUERY, search: 'zed', page: 3 })
    })
    expect(result.current[0]).toEqual({ ...DEFAULT_CLIENT_QUERY, search: 'zed', page: 3 })
  })
})
