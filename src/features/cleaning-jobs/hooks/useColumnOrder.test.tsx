import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useColumnOrder } from '@/features/cleaning-jobs/hooks/useColumnOrder'
import {
  COLUMN_ORDER_STORAGE_KEY,
  DEFAULT_COLUMN_ORDER,
} from '@/features/cleaning-jobs/utils/columnOrder'

beforeEach(() => {
  window.localStorage.clear()
})

describe('useColumnOrder', () => {
  it('starts from the default order when nothing is saved', () => {
    const { result } = renderHook(() => useColumnOrder())
    expect(result.current.order).toEqual([...DEFAULT_COLUMN_ORDER])
  })

  it('starts from the order saved in localStorage', () => {
    window.localStorage.setItem(
      COLUMN_ORDER_STORAGE_KEY,
      JSON.stringify(['total_rate', 'assignee']),
    )
    const { result } = renderHook(() => useColumnOrder())
    expect(result.current.order[0]).toBe('total_rate')
    expect(result.current.order[1]).toBe('assignee')
  })

  it('saves a new order to localStorage', () => {
    const { result } = renderHook(() => useColumnOrder())
    const next = [...result.current.order].reverse()
    act(() => {
      result.current.setOrder(next)
    })
    expect(result.current.order).toEqual(next)
    expect(JSON.parse(window.localStorage.getItem(COLUMN_ORDER_STORAGE_KEY) ?? 'null')).toEqual(
      next,
    )
  })
})
