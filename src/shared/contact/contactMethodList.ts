/** The three ways to reach a job's contact, as the list returns them. */
export interface ContactMethodValues {
  contact_no: string | null
  whatsapp: string | null
  messenger_link: string | null
}

export type ContactMethodKind = 'number' | 'whatsapp' | 'messenger'

/** One way to reach the contact, with its value trimmed. */
export interface ContactMethod {
  kind: ContactMethodKind
  value: string
}

/**
 * The ways to reach the contact, in the order number, WhatsApp, Messenger. A value that is missing
 * or blank is left out, so a job with none returns an empty list.
 */
export function contactMethodEntries(methods: ContactMethodValues): ContactMethod[] {
  const entries: [ContactMethodKind, string | null][] = [
    ['number', methods.contact_no],
    ['whatsapp', methods.whatsapp],
    ['messenger', methods.messenger_link],
  ]
  return entries.flatMap(([kind, value]) => {
    const text = value?.trim() ?? ''
    return text === '' ? [] : [{ kind, value: text }]
  })
}

/** Ways to reach the contact that share one value, shown on one line with their icons. */
export interface ContactMethodGroup {
  kinds: ContactMethodKind[]
  value: string
}

/**
 * Groups the entries that have the same value, keeping the order of first appearance. So when the
 * number and WhatsApp are the same, one group holds both and the value is shown once.
 */
export function groupContactMethods(entries: ContactMethod[]): ContactMethodGroup[] {
  const groups: ContactMethodGroup[] = []
  for (const { kind, value } of entries) {
    const group = groups.find((g) => g.value === value)
    if (group) group.kinds.push(kind)
    else groups.push({ kinds: [kind], value })
  }
  return groups
}
