import { describe, expect, it } from 'vitest'
import { DEFAULT_COLUMN_ORDER, parseColumnOrder } from '@/features/cleaning-jobs/utils/columnOrder'

describe('parseColumnOrder', () => {
  it('returns the default order when nothing is saved', () => {
    expect(DEFAULT_COLUMN_ORDER).toContain('recurring_type')
    expect(DEFAULT_COLUMN_ORDER).toContain('hours')
    expect(DEFAULT_COLUMN_ORDER).toContain('payment_status')
    expect(parseColumnOrder(null)).toEqual([...DEFAULT_COLUMN_ORDER])
  })

  it('keeps the saved order', () => {
    const order = parseColumnOrder(JSON.stringify(['total_rate', 'assignee']))
    expect(order.slice(0, 2)).toEqual(['total_rate', 'assignee'])
    expect(order).toHaveLength(DEFAULT_COLUMN_ORDER.length)
  })

  it('drops unknown and repeated keys, and adds missing columns at the end in default order', () => {
    const order = parseColumnOrder(JSON.stringify(['pets', 'nope', 'pets', 'status']))
    expect(order.slice(0, 2)).toEqual(['pets', 'status'])
    expect(order).not.toContain('nope')
    expect(order.filter((key) => key === 'pets')).toHaveLength(1)
    expect(order).toHaveLength(DEFAULT_COLUMN_ORDER.length)
  })

  it('falls back to the default order for a broken value', () => {
    expect(parseColumnOrder('not json')).toEqual([...DEFAULT_COLUMN_ORDER])
    expect(parseColumnOrder('{"a":1}')).toEqual([...DEFAULT_COLUMN_ORDER])
  })
})
