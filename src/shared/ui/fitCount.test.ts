import { describe, expect, it } from 'vitest'
import { fitCount } from '@/shared/ui/fitCount'

describe('fitCount', () => {
  it('returns every tag when they all fit without a +N tag', () => {
    expect(fitCount([50, 50, 50], 30, 50 + 50 + 50 + 8)).toBe(3)
  })

  it('returns no tags when even the first one with +N does not fit', () => {
    expect(fitCount([100, 100], 40, 120)).toBe(0)
  })

  it('keeps as many leading tags as fit beside a +N tag', () => {
    // 2 tags = 50 + 4 + 50 = 104; plus room: 104 + 4 + 30 = 138 <= 150; 3 tags: 158 + 34 > 150
    expect(fitCount([50, 50, 50, 50], 30, 150)).toBe(2)
  })

  it('returns zero for no tags', () => {
    expect(fitCount([], 30, 0)).toBe(0)
  })
})
