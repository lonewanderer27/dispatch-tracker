import { describe, expect, it } from 'vitest'
import { compareCleaners } from '@/shared/cleaner/cleanerOrder'

describe('compareCleaners', () => {
  it('orders by first name, so the list reads alphabetically as shown', () => {
    const names = [
      { first_name: 'Zed', last_name: 'Adams' },
      { first_name: 'Amy', last_name: 'Brown' },
    ]
    expect(names.sort(compareCleaners).map((n) => n.first_name)).toEqual(['Amy', 'Zed'])
  })

  it('breaks a tie on first name by last name', () => {
    const names = [
      { first_name: 'Amy', last_name: 'Zhou' },
      { first_name: 'Amy', last_name: 'Brown' },
    ]
    expect(names.sort(compareCleaners).map((n) => n.last_name)).toEqual(['Brown', 'Zhou'])
  })
})
