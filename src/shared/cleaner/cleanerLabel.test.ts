import { describe, expect, it } from 'vitest'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'

describe('cleanerLabel', () => {
  it('joins first, middle and last name', () => {
    expect(cleanerLabel({ first_name: 'Amy', middle_name: 'Lee', last_name: 'Brown' })).toBe(
      'Amy Lee Brown',
    )
  })

  it('skips a missing or blank middle name', () => {
    expect(cleanerLabel({ first_name: 'Zed', middle_name: null, last_name: 'Adams' })).toBe(
      'Zed Adams',
    )
    expect(cleanerLabel({ first_name: 'Zed', middle_name: ' ', last_name: 'Adams' })).toBe(
      'Zed Adams',
    )
  })
})
