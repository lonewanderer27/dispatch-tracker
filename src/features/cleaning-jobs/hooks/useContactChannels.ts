import { useList } from '@refinedev/core'
import type { Contact } from '@/types/db'

/** The contact's ways to be reached besides the phone number. Either can be missing. */
export type ContactChannels = Pick<Contact, 'messenger_link' | 'whatsapp'>

/**
 * The Messenger link and WhatsApp number of one contact. Loads nothing until a contact is chosen,
 * and returns undefined until the row has loaded.
 */
export function useContactChannels(contactId: string | undefined): ContactChannels | undefined {
  const { result } = useList<Contact>({
    resource: 'contacts',
    pagination: { mode: 'off' },
    filters: contactId ? [{ field: 'id', operator: 'eq', value: contactId }] : [],
    meta: { select: 'id, messenger_link, whatsapp' },
    queryOptions: { enabled: Boolean(contactId) },
  })
  if (!contactId) return undefined
  return result.data.find((row) => row.id === contactId)
}
