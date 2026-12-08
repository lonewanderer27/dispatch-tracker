import type { Contact } from '@/types/db'

/** The URL param that holds the chosen contact id, or `new` while a contact is being added. */
export const CONTACT_PARAM = 'contact'
export const NEW_CONTACT_PARAM = 'new'

export type ContactSelection =
  { mode: 'add' } | { mode: 'edit'; contact: Contact } | { mode: 'empty' }

/**
 * What the Contacts section shows. `new` is add mode. Otherwise the contact with that id, and when
 * the param is missing or matches nothing, the first contact. A client with none is `empty`.
 */
export function resolveContactSelection(
  param: string | null,
  contacts: Contact[],
): ContactSelection {
  if (param === NEW_CONTACT_PARAM) return { mode: 'add' }
  const contact = contacts.find((candidate) => candidate.id === param) ?? contacts[0]
  return contact ? { mode: 'edit', contact } : { mode: 'empty' }
}
