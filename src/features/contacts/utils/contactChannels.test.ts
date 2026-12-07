import { describe, expect, it } from 'vitest'
import { blankChannelsToNull } from '@/features/contacts/utils/contactChannels'

describe('blankChannelsToNull', () => {
  it('trims a value and keeps the other fields', () => {
    expect(
      blankChannelsToNull({
        first_name: 'Ada',
        messenger_link: ' https://m.me/ada ',
        whatsapp: ' +61 400 000 000',
      }),
    ).toEqual({
      first_name: 'Ada',
      messenger_link: 'https://m.me/ada',
      whatsapp: '+61 400 000 000',
    })
  })

  it('turns a blank, whitespace or missing value into null', () => {
    expect(blankChannelsToNull({ messenger_link: '', whatsapp: '   ' })).toEqual({
      messenger_link: null,
      whatsapp: null,
    })
    expect(blankChannelsToNull({})).toEqual({ messenger_link: null, whatsapp: null })
  })
})
