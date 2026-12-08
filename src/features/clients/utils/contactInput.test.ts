import { describe, expect, it } from 'vitest'
import {
  hasContactChanges,
  toContactFormValues,
  toContactInput,
} from '@/features/clients/utils/contactInput'
import type { Contact } from '@/types/db'

const contact: Contact = {
  id: 'k1',
  client_id: 'c1',
  first_name: 'Amy',
  last_name: 'Adams',
  contact_no: '0400 000 001',
  messenger_link: null,
  whatsapp: null,
}

describe('toContactFormValues', () => {
  it('turns a missing value into an empty string', () => {
    expect(toContactFormValues(contact)).toEqual({
      first_name: 'Amy',
      last_name: 'Adams',
      contact_no: '0400 000 001',
      messenger_link: '',
      whatsapp: '',
    })
  })
})

describe('toContactInput', () => {
  it('trims the required texts and turns a blank Messenger or WhatsApp into null', () => {
    expect(
      toContactInput({
        first_name: ' Bo ',
        last_name: 'Lee ',
        contact_no: ' 0412',
        messenger_link: '  ',
        whatsapp: '',
      }),
    ).toEqual({
      first_name: 'Bo',
      last_name: 'Lee',
      contact_no: '0412',
      messenger_link: null,
      whatsapp: null,
    })
  })

  it('keeps a Messenger link and a WhatsApp number that have text', () => {
    expect(
      toContactInput({
        first_name: 'Bo',
        last_name: 'Lee',
        contact_no: '0412',
        messenger_link: ' https://m.me/bo ',
        whatsapp: '+61 400 000 000',
      }),
    ).toMatchObject({ messenger_link: 'https://m.me/bo', whatsapp: '+61 400 000 000' })
  })
})

describe('hasContactChanges', () => {
  const initial = toContactFormValues(contact)

  it('is false for the saved values, or before the form has values', () => {
    expect(hasContactChanges(initial, { ...initial })).toBe(false)
    expect(hasContactChanges(initial, undefined)).toBe(false)
  })

  it('ignores spaces at the ends', () => {
    expect(hasContactChanges(initial, { ...initial, first_name: ' Amy ' })).toBe(false)
  })

  it('is true when a value changes', () => {
    expect(hasContactChanges(initial, { ...initial, last_name: 'Adamson' })).toBe(true)
    expect(hasContactChanges({}, { first_name: 'Amy' })).toBe(true)
  })
})
