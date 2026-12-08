/** The company's contact fields as the form gives them. */
export interface ContactFormValues {
  email?: string | null
  contact_no?: string | null
  messenger_link?: string | null
  whatsapp?: string | null
}

/** The contact columns of companies, as save_company takes them. A null clears the column. */
export interface ContactInput {
  email: string | null
  contact_no: string | null
  messenger_link: string | null
  whatsapp: string | null
}

/**
 * Turns the contact fields into the company's contact columns: text is trimmed, and a blank field
 * becomes null. The email is required by the form and by save_company; the others are optional.
 */
export function toContactInput(values: ContactFormValues): ContactInput {
  const clean = (value: string | null | undefined): string | null => {
    const text = value?.trim() ?? ''
    return text === '' ? null : text
  }
  return {
    email: clean(values.email),
    contact_no: clean(values.contact_no),
    messenger_link: clean(values.messenger_link),
    whatsapp: clean(values.whatsapp),
  }
}
