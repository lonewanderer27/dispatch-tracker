import { describe, expect, it } from 'vitest'
import { resolveContactSelection } from '@/features/clients/utils/resolveContactSelection'
import type { Contact } from '@/types/db'

function contact(id: string): Contact {
  return {
    id,
    client_id: 'c1',
    first_name: id,
    last_name: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
  }
}

describe('resolveContactSelection', () => {
  const contacts = [contact('a'), contact('b')]

  it('adds when the param is new', () => {
    expect(resolveContactSelection('new', contacts)).toEqual({ mode: 'add' })
  })

  it('edits the contact with the param id', () => {
    expect(resolveContactSelection('b', contacts)).toEqual({ mode: 'edit', contact: contacts[1] })
  })

  it('falls back to the first contact for no param or an unknown id', () => {
    expect(resolveContactSelection(null, contacts)).toEqual({ mode: 'edit', contact: contacts[0] })
    expect(resolveContactSelection('zzz', contacts)).toEqual({ mode: 'edit', contact: contacts[0] })
  })

  it('is empty when the client has no contacts', () => {
    expect(resolveContactSelection(null, [])).toEqual({ mode: 'empty' })
  })
})
