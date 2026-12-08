import { blankChannelsToNull } from '@/features/clients/utils/contactChannels'
import type { Contact } from '@/types/db'

/** The values of the contact form. Missing keys are fields the user has not touched. */
export interface ContactValues {
  first_name?: string
  last_name?: string
  contact_no?: string
  messenger_link?: string | null
  whatsapp?: string | null
}

const KEYS: (keyof ContactValues)[] = [
  'first_name',
  'last_name',
  'contact_no',
  'messenger_link',
  'whatsapp',
]

/** A saved contact as form values: a missing value is an empty string, so the inputs stay controlled. */
export function toContactFormValues(contact: Contact): ContactValues {
  return {
    first_name: contact.first_name,
    last_name: contact.last_name ?? '',
    contact_no: contact.contact_no ?? '',
    messenger_link: contact.messenger_link ?? '',
    whatsapp: contact.whatsapp ?? '',
  }
}

function text(value: string | null | undefined): string {
  return (value ?? '').trim()
}

/** What is saved for a contact: the three required texts trimmed, a blank Messenger or WhatsApp null. */
export interface ContactInput {
  first_name: string
  last_name: string
  contact_no: string
  messenger_link: string | null
  whatsapp: string | null
}

/** The form values as the row to save. Used by Edit Client (section) and Create Client. */
export function toContactInput(values: ContactValues): ContactInput {
  return blankChannelsToNull({
    first_name: text(values.first_name),
    last_name: text(values.last_name),
    contact_no: text(values.contact_no),
    messenger_link: values.messenger_link ?? null,
    whatsapp: values.whatsapp ?? null,
  })
}

/** True when the form differs from the saved values, ignoring spaces at the ends. */
export function hasContactChanges(
  initial: ContactValues,
  values: ContactValues | undefined,
): boolean {
  if (values === undefined) return false
  return KEYS.some((key) => text(initial[key]) !== text(values[key]))
}
