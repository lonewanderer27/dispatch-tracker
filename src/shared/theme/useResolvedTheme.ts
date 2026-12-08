import { useEffect, useSyncExternalStore } from 'react'
import { resolveThemeMode, type ThemeMode } from '@/shared/theme/themeMode'
import { getThemePreference, subscribeThemePreference } from '@/shared/theme/themeStore'

const DARK_QUERY = '(prefers-color-scheme: dark)'

function subscribeSystem(onChange: () => void): () => void {
  const query = window.matchMedia(DARK_QUERY)
  query.addEventListener('change', onChange)
  return () => {
    query.removeEventListener('change', onChange)
  }
}

function systemPrefersDark(): boolean {
  return window.matchMedia(DARK_QUERY).matches
}

/**
 * The theme to show now: the preference with 'auto' resolved against the device, updated live when
 * the device switches. Also sets <html data-theme>, which brand.css uses for the page colours.
 */
export function useResolvedTheme(): ThemeMode {
  const preference = useSyncExternalStore(subscribeThemePreference, getThemePreference)
  const systemDark = useSyncExternalStore(subscribeSystem, systemPrefersDark)
  const mode = resolveThemeMode(preference, systemDark)

  useEffect(() => {
    document.documentElement.dataset.theme = mode
  }, [mode])

  return mode
}
