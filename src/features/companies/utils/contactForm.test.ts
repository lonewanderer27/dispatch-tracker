import { describe, expect, it } from 'vitest'
import { toContactInput } from '@/features/companies/utils/contactForm'

describe('toContactInput', () => {
  it('trims every field and turns a blank one into null', () => {
    expect(
      toContactInput({
        email: '  hello@tidyteam.example ',
        contact_no: '   ',
        messenger_link: 'https://m.me/tidyteam-demo',
        whatsapp: '',
      }),
    ).toEqual({
      email: 'hello@tidyteam.example',
      contact_no: null,
      messenger_link: 'https://m.me/tidyteam-demo',
      whatsapp: null,
    })
  })

  it('gives every field, null when the form has no value for it', () => {
    expect(toContactInput({})).toEqual({
      email: null,
      contact_no: null,
      messenger_link: null,
      whatsapp: null,
    })
  })
})
