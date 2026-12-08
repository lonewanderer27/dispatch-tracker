import { usePreferredTheme } from '@/shared/theme/usePreferredTheme'

// Renders nothing. Mounted inside <Refine> so the signed-in user's saved theme is loaded on every
// page and copied into the theme store, which App.tsx (outside Refine) reads.
export function ThemeSync() {
  usePreferredTheme()
  return null
}
