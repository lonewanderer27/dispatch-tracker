/** A text value trimmed, or null when it is missing or blank (so the database stores NULL, not ''). */
function textOrNull(value: string | null | undefined): string | null {
  const text = value?.trim() ?? ''
  return text === '' ? null : text
}

/** The form values with a blank Messenger link or WhatsApp number turned into null. */
export function blankChannelsToNull<
  T extends { messenger_link?: string | null; whatsapp?: string | null },
>(values: T): T {
  return {
    ...values,
    messenger_link: textOrNull(values.messenger_link),
    whatsapp: textOrNull(values.whatsapp),
  }
}
