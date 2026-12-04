import { describe, expect, it } from 'vitest'
import { NOTES_PREVIEW_LENGTH, notesPreview } from '@/features/cleaning-jobs/utils/notesPreview'

describe('notesPreview', () => {
  it('does not shorten a note of exactly the preview length', () => {
    const notes = 'a'.repeat(NOTES_PREVIEW_LENGTH)
    expect(notes.length).toBe(120)
    expect(notesPreview(notes)).toEqual({ preview: notes, isLong: false })
  })

  it('shortens a note one character longer, with an ellipsis', () => {
    const notes = `${'word '.repeat(24)}x`
    expect(notes.length).toBe(121)
    const { preview, isLong } = notesPreview(notes)
    expect(isLong).toBe(true)
    expect(preview.endsWith('…')).toBe(true)
    expect(preview.length).toBeLessThanOrEqual(121)
  })

  it('cuts a long note with no space at the preview length', () => {
    const notes = 'b'.repeat(130)
    const { preview, isLong } = notesPreview(notes)
    expect(isLong).toBe(true)
    expect(preview).toBe(`${'b'.repeat(120)}…`)
  })
})
