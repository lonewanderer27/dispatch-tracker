import { describe, expect, it } from 'vitest'
import { contactFullName } from '@/features/clients/utils/contactName'

describe('contactFullName', () => {
  it('joins the first and last name', () => {
    expect(contactFullName({ first_name: 'Amy', last_name: 'Adams' })).toBe('Amy Adams')
  })

  it('skips a missing or blank last name', () => {
    expect(contactFullName({ first_name: 'Amy', last_name: null })).toBe('Amy')
    expect(contactFullName({ first_name: 'Amy', last_name: '  ' })).toBe('Amy')
  })
})
