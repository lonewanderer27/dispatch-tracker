import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { isUuid } from '@/shared/url/urlParams'
import { useUrlIdList } from '@/shared/url/useUrlIdList'

const A = '10000000-0000-0000-0000-000000000001'
const B = '10000000-0000-0000-0000-000000000004'

function setup(url: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  )
  return renderHook(() => ({ list: useUrlIdList('company', isUuid), location: useLocation() }), {
    wrapper,
  })
}

describe('useUrlIdList', () => {
  it('reads the list from the URL', () => {
    const { result } = setup(`/cleaners?company=${A}`)
    expect(result.current.list[0]).toEqual([A])
  })

  it('writes the list to the URL and keeps the other params', () => {
    const { result } = setup('/cleaners?page=2')
    act(() => {
      result.current.list[1]([A, B])
    })
    expect(result.current.location.search).toBe(`?page=2&company=${A}%2C${B}`)
    expect(result.current.list[0]).toEqual([A, B])
  })

  it('removes its param when the list is cleared, and keeps the other params', () => {
    const { result } = setup(`/cleaners?page=2&company=${A}`)
    act(() => {
      result.current.list[1]([])
    })
    expect(result.current.location.search).toBe('?page=2')
  })
})
