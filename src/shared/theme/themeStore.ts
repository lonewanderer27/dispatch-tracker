import {
  readStoredThemePreference,
  writeStoredThemePreference,
  type ThemePreference,
} from '@/shared/theme/themeMode'

// The theme preference the app is showing right now. It lives outside React because the theme
// provider in App.tsx sits outside Refine, so it cannot read the profile with Refine hooks.
// It starts from the localStorage cache; ThemeSync replaces it with the saved profile value.
let current: ThemePreference = readStoredThemePreference()
const listeners = new Set<() => void>()

export function getThemePreference(): ThemePreference {
  return current
}

export function setThemePreference(preference: ThemePreference): void {
  if (preference === current) return
  current = preference
  writeStoredThemePreference(preference)
  listeners.forEach((listener) => {
    listener()
  })
}

/** For useSyncExternalStore. Returns the function that unsubscribes. */
export function subscribeThemePreference(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
