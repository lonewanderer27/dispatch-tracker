/** The three ways to reach a job's contact, as the list returns them. */
interface ContactMethods {
  contact_no: string | null
  whatsapp: string | null
  messenger_link: string | null
}

/**
 * The lines of the Contact column: "Contact No: ...", "WhatsApp: ..." and "Messenger: ...", in that
 * order. A value that is missing or blank is left out, so a job with none returns an empty list.
 */
export function contactMethodLines(methods: ContactMethods): string[] {
  const entries: [string, string | null][] = [
    ['Contact No', methods.contact_no],
    ['WhatsApp', methods.whatsapp],
    ['Messenger', methods.messenger_link],
  ]
  return entries.flatMap(([label, value]) => {
    const text = value?.trim() ?? ''
    return text === '' ? [] : [`${label}: ${text}`]
  })
}
