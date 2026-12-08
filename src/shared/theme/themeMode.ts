// The theme a user can choose. 'auto' follows the device; 'light' and 'dark' override it.
// The database has the same list in the check constraint profiles_preferred_theme_valid
// (supabase/migrations/0073_profiles_preferred_theme.sql).
export const THEME_PREFERENCES = ['auto', 'light', 'dark'] as const

export type ThemePreference = (typeof THEME_PREFERENCES)[number]

/** What is actually shown: 'auto' is resolved to one of these. */
export type ThemeMode = 'light' | 'dark'

export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'auto'

export const THEME_LABELS: Record<ThemePreference, string> = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
}

/** The localStorage key. index.html reads the same key before first paint. */
export const THEME_STORAGE_KEY = 'preferred_theme'

export function isThemePreference(value: unknown): value is ThemePreference {
  return THEME_PREFERENCES.some((preference) => preference === value)
}

// Anything unknown (null, an old or misspelt value) means Auto.
export function toThemePreference(value: unknown): ThemePreference {
  return isThemePreference(value) ? value : DEFAULT_THEME_PREFERENCE
}

export function resolveThemeMode(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ThemeMode {
  if (preference === 'auto') return systemPrefersDark ? 'dark' : 'light'
  return preference
}

// localStorage can throw (private mode, storage turned off); the theme then just is not cached.
export function readStoredThemePreference(
  storage: Pick<Storage, 'getItem'> = window.localStorage,
): ThemePreference {
  try {
    return toThemePreference(storage.getItem(THEME_STORAGE_KEY))
  } catch {
    return DEFAULT_THEME_PREFERENCE
  }
}

export function writeStoredThemePreference(
  preference: ThemePreference,
  storage: Pick<Storage, 'setItem'> = window.localStorage,
): void {
  try {
    storage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    /* not cached; the saved profile value still applies on the next load */
  }
}
