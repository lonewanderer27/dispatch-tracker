/** Notes longer than this show a preview and a Read more button. */
export const NOTES_PREVIEW_LENGTH = 120

/**
 * The text to show for notes in the list: all of it when it is short, otherwise the first
 * NOTES_PREVIEW_LENGTH characters, cut at the last space before that point, and `…`.
 */
export function notesPreview(notes: string): { preview: string; isLong: boolean } {
  if (notes.length <= NOTES_PREVIEW_LENGTH) return { preview: notes, isLong: false }
  const cut = notes.slice(0, NOTES_PREVIEW_LENGTH)
  const space = cut.lastIndexOf(' ')
  const head = space > 0 ? cut.slice(0, space) : cut
  return { preview: `${head.trimEnd()}…`, isLong: true }
}
