import { describe, expect, it } from 'vitest'
import { compareVariants, variantLabel } from '@/features/invoices/utils/invoiceVariants'

describe('invoiceVariants', () => {
  it('labels the four seeded styles', () => {
    expect(['classic', 'modern', 'two-tone', 'bold-header'].map(variantLabel)).toEqual([
      'Classic',
      'Modern',
      'Two-Tone',
      'Bold Header',
    ])
  })

  it('labels any other style in title case', () => {
    expect(variantLabel('night_sky')).toBe('Night Sky')
  })

  it('sorts the seeded styles first, then the rest by name', () => {
    expect(['zebra', 'bold-header', 'apple', 'classic', 'two-tone'].sort(compareVariants)).toEqual([
      'classic',
      'two-tone',
      'bold-header',
      'apple',
      'zebra',
    ])
  })
})
