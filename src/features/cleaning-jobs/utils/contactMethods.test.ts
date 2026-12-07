import { describe, expect, it } from 'vitest'
import { contactMethodLines } from '@/features/cleaning-jobs/utils/contactMethods'

describe('contactMethodLines', () => {
  it('returns the number, WhatsApp and Messenger, in that order', () => {
    expect(
      contactMethodLines({
        contact_no: '780-555-0100',
        whatsapp: '+61 400 000 000',
        messenger_link: 'https://m.me/ada',
      }),
    ).toEqual([
      'Contact No: 780-555-0100',
      'WhatsApp: +61 400 000 000',
      'Messenger: https://m.me/ada',
    ])
  })

  it('leaves out a missing value', () => {
    expect(
      contactMethodLines({ contact_no: '780-555-0100', whatsapp: null, messenger_link: null }),
    ).toEqual(['Contact No: 780-555-0100'])
    expect(
      contactMethodLines({ contact_no: null, whatsapp: '+61 400 000 000', messenger_link: null }),
    ).toEqual(['WhatsApp: +61 400 000 000'])
  })

  it('leaves out a blank value and trims the others', () => {
    expect(
      contactMethodLines({ contact_no: '  ', whatsapp: ' +61 400 000 000 ', messenger_link: '' }),
    ).toEqual(['WhatsApp: +61 400 000 000'])
  })

  it('returns no lines when there is nothing to show', () => {
    expect(contactMethodLines({ contact_no: null, whatsapp: null, messenger_link: null })).toEqual(
      [],
    )
  })
})
