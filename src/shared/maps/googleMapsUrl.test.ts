import { describe, expect, it } from 'vitest'
import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'

describe('googleMapsSearchUrl', () => {
  it('builds a Google Maps search link with the address URL-encoded', () => {
    expect(googleMapsSearchUrl('12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA')).toBe(
      'https://www.google.com/maps/search/?api=1&query=12%20Maple%20Ridge%20Crescent%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
    )
  })

  it('encodes characters that would break the query string', () => {
    expect(googleMapsSearchUrl('Unit 4 & 5, #12')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Unit%204%20%26%205%2C%20%2312',
    )
  })

  it('trims the address before encoding it', () => {
    expect(googleMapsSearchUrl('  1 Main St  ')).toBe(
      'https://www.google.com/maps/search/?api=1&query=1%20Main%20St',
    )
  })

  it('returns null for a missing or blank address', () => {
    expect(googleMapsSearchUrl(null)).toBeNull()
    expect(googleMapsSearchUrl(undefined)).toBeNull()
    expect(googleMapsSearchUrl('')).toBeNull()
    expect(googleMapsSearchUrl('   ')).toBeNull()
  })
})
