import { describe, expect, it } from 'vitest'
import {
  contactMethodEntries,
  groupContactMethods,
} from '@/features/cleaning-jobs/utils/contactMethods'

describe('contactMethodEntries', () => {
  it('returns the number, WhatsApp and Messenger, in that order', () => {
    expect(
      contactMethodEntries({
        contact_no: '780-555-0100',
        whatsapp: '+61 400 000 000',
        messenger_link: 'https://m.me/ada',
      }),
    ).toEqual([
      { kind: 'number', value: '780-555-0100' },
      { kind: 'whatsapp', value: '+61 400 000 000' },
      { kind: 'messenger', value: 'https://m.me/ada' },
    ])
  })

  it('leaves out a missing value', () => {
    expect(
      contactMethodEntries({ contact_no: '780-555-0100', whatsapp: null, messenger_link: null }),
    ).toEqual([{ kind: 'number', value: '780-555-0100' }])
    expect(
      contactMethodEntries({ contact_no: null, whatsapp: '+61 400 000 000', messenger_link: null }),
    ).toEqual([{ kind: 'whatsapp', value: '+61 400 000 000' }])
  })

  it('leaves out a blank value and trims the others', () => {
    expect(
      contactMethodEntries({ contact_no: '  ', whatsapp: ' +61 400 000 000 ', messenger_link: '' }),
    ).toEqual([{ kind: 'whatsapp', value: '+61 400 000 000' }])
  })

  it('returns no entries when there is nothing to show', () => {
    expect(
      contactMethodEntries({ contact_no: null, whatsapp: null, messenger_link: null }),
    ).toEqual([])
  })
})

describe('groupContactMethods', () => {
  it('puts methods with the same value on one group, in order of first appearance', () => {
    expect(
      groupContactMethods([
        { kind: 'number', value: '780-555-0100' },
        { kind: 'whatsapp', value: '780-555-0100' },
        { kind: 'messenger', value: 'https://m.me/ada' },
      ]),
    ).toEqual([
      { kinds: ['number', 'whatsapp'], value: '780-555-0100' },
      { kinds: ['messenger'], value: 'https://m.me/ada' },
    ])
  })

  it('keeps each method on its own group when no values match', () => {
    expect(
      groupContactMethods([
        { kind: 'number', value: '780-555-0100' },
        { kind: 'whatsapp', value: '+61 400 000 000' },
      ]),
    ).toEqual([
      { kinds: ['number'], value: '780-555-0100' },
      { kinds: ['whatsapp'], value: '+61 400 000 000' },
    ])
  })

  it('returns no groups for no entries', () => {
    expect(groupContactMethods([])).toEqual([])
  })
})
