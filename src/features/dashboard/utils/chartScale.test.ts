import { describe, expect, it } from 'vitest'
import {
  computeAxisTop,
  integerTicks,
  integerYScale,
  numericYScale,
} from '@/features/dashboard/utils/chartScale'

describe('chartScale', () => {
  it('always places integer axis top strictly above maxValue', () => {
    expect(computeAxisTop(0, { integer: true })).toBe(2)
    expect(computeAxisTop(1, { integer: true })).toBe(2)
    expect(computeAxisTop(2, { integer: true })).toBe(3)
    expect(computeAxisTop(11, { integer: true })).toBe(15)
    expect(computeAxisTop(44, { integer: true })).toBe(60)
  })

  it('always places numeric axis top strictly above maxValue with headroom', () => {
    expect(computeAxisTop(0)).toBe(10)
    expect(computeAxisTop(51.14)).toBe(80)
    expect(computeAxisTop(20)).toBe(25)
    expect(computeAxisTop(187)).toBe(250)
    expect(computeAxisTop(715)).toBe(1000)
  })

  it('generates whole-number ticks without decimals', () => {
    expect(integerTicks(2)).toEqual([0, 1, 2])
    expect(integerTicks(3)).toEqual([0, 1, 2, 3])
    expect(integerTicks(10)).toEqual([0, 2, 4, 6, 8, 10])
    expect(integerYScale(1).tickMethod()).toEqual([0, 1, 2])
    expect(numericYScale(40).domain).toEqual([0, 50])
  })
})
