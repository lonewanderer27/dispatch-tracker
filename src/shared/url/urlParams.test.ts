import { describe, expect, it } from 'vitest'
import { isUuid, readList, writeList } from '@/shared/url/urlParams'

const A = '10000000-0000-0000-0000-000000000001'
const B = '10000000-0000-0000-0000-000000000004'
const anything = () => true

describe('isUuid', () => {
  it('accepts a uuid and rejects other text', () => {
    expect(isUuid(A)).toBe(true)
    expect(isUuid('nope')).toBe(false)
    expect(isUuid('')).toBe(false)
  })
})

describe('readList', () => {
  it('returns an empty list when the param is missing', () => {
    expect(readList(new URLSearchParams(''), 'status', anything)).toEqual([])
  })

  it('splits on commas, drops rejected and empty values, and removes duplicates', () => {
    const params = new URLSearchParams(`status=${A},,nope,${B},${A}`)
    expect(readList(params, 'status', isUuid)).toEqual([A, B])
  })
})

describe('writeList', () => {
  it('sets the param comma-separated', () => {
    expect(writeList(new URLSearchParams(), 'status', [A, B]).toString()).toBe(`status=${A}%2C${B}`)
  })

  it('removes the param when the list is empty, and keeps other params', () => {
    const params = new URLSearchParams(`status=${A}&page=2`)
    expect(writeList(params, 'status', []).toString()).toBe('page=2')
  })
})
