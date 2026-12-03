/** Space between tags in pixels; matches the gap set on the tag row. */
export const TAG_GAP = 4

/**
 * How many leading tags fit in `available` pixels, leaving room for a trailing "+N" tag of
 * `plusWidth` when some are left out. Returns every tag when all of them fit.
 */
export function fitCount(
  widths: number[],
  plusWidth: number,
  available: number,
  gap: number = TAG_GAP,
): number {
  const total = widths.reduce((sum, width, i) => sum + width + (i > 0 ? gap : 0), 0)
  if (total <= available) return widths.length
  let used = 0
  let count = 0
  for (const [i, width] of widths.entries()) {
    const next = used + (i > 0 ? gap : 0) + width
    if (next + gap + plusWidth > available) break
    used = next
    count = i + 1
  }
  return count
}
