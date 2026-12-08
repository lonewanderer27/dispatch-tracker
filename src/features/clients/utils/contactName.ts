/** The first and last name, skipping a missing or blank last name. */
export function contactFullName(contact: { first_name: string; last_name: string | null }): string {
  return [contact.first_name, contact.last_name]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(' ')
}
