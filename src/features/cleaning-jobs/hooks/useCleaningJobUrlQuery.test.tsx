import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { DEFAULT_QUERY } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { useCleaningJobUrlQuery } from '@/features/cleaning-jobs/hooks/useCleaningJobUrlQuery'

const DONE = '10000000-0000-0000-0000-000000000004'

function setup(url: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  )
  return renderHook(() => ({ url: useCleaningJobUrlQuery(), location: useLocation() }), { wrapper })
}

describe('useCleaningJobUrlQuery', () => {
  it('reads the query from the URL', () => {
    const { result } = setup(`/cleaning-jobs?status=${DONE}&page=2`)
    const [query] = result.current.url
    expect(query.filters.cleaningStatusIds).toEqual([DONE])
    expect(query.page).toBe(2)
  })

  it('writes a change to the URL, and the next read sees it', () => {
    const { result } = setup('/cleaning-jobs')
    const [query, setQuery] = result.current.url
    act(() => {
      setQuery({ ...query, filters: { ...query.filters, cleaningStatusIds: [DONE] }, page: 1 })
    })
    expect(result.current.location.search).toBe(`?status=${DONE}`)
    expect(result.current.url[0].filters.cleaningStatusIds).toEqual([DONE])
  })

  it('clears the URL when the query goes back to the default', () => {
    const { result } = setup(`/cleaning-jobs?status=${DONE}`)
    act(() => {
      result.current.url[1](DEFAULT_QUERY)
    })
    expect(result.current.location.search).toBe('')
  })
})
