// Template styles (invoice_templates.variant, 0018). The four seeded styles have fixed labels and
// order; any other variant an Admin adds is shown after them, its name written in title case.
const KNOWN_VARIANTS: readonly { variant: string; label: string }[] = [
  { variant: 'classic', label: 'Classic' },
  { variant: 'modern', label: 'Modern' },
  { variant: 'two-tone', label: 'Two-Tone' },
  { variant: 'bold-header', label: 'Bold Header' },
]

/** The label of a style, for example "Two-Tone" for `two-tone`. */
export function variantLabel(variant: string): string {
  const known = KNOWN_VARIANTS.find((entry) => entry.variant === variant)
  if (known) return known.label
  return variant
    .split(/[-_\s]+/)
    .filter((word) => word !== '')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

/** Sorts styles: the four seeded ones first in their fixed order, then the rest by name. */
export function compareVariants(a: string, b: string): number {
  const rank = (variant: string) => {
    const index = KNOWN_VARIANTS.findIndex((entry) => entry.variant === variant)
    return index === -1 ? KNOWN_VARIANTS.length : index
  }
  return rank(a) - rank(b) || a.localeCompare(b)
}
