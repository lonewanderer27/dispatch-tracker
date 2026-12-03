/** A cleaner's full name: first, middle and last, with a missing middle name skipped. */
export function cleanerLabel(cleaner: {
  first_name: string
  middle_name: string | null
  last_name: string
}): string {
  return [cleaner.first_name, cleaner.middle_name, cleaner.last_name]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(' ')
}
