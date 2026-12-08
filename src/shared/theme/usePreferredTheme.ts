import { useEffect } from 'react'
import { useGetIdentity, useOne, useUpdate } from '@refinedev/core'
import {
  DEFAULT_THEME_PREFERENCE,
  THEME_LABELS,
  toThemePreference,
  type ThemePreference,
} from '@/shared/theme/themeMode'
import { setThemePreference } from '@/shared/theme/themeStore'
import type { Profile } from '@/types/db'

/**
 * Reads and saves profiles.preferred_theme for the signed-in user. Whenever the saved value is
 * known it is copied into the theme store, which is what actually changes the colours.
 */
export function usePreferredTheme() {
  const { data: identity } = useGetIdentity<{ id: string }>()
  const userId = identity?.id
  const { result: profile } = useOne<Profile>({
    resource: 'profiles',
    id: userId,
    // This runs on every page. Live (realtime) updates on profiles would open a second channel on
    // profiles and crash the app with "cannot add postgres_changes callbacks after subscribe()".
    liveMode: 'off',
    queryOptions: { enabled: userId !== undefined },
  })
  const { mutate, mutation } = useUpdate<Profile>()

  const saved: ThemePreference | undefined =
    profile === undefined ? undefined : toThemePreference(profile.preferred_theme)

  useEffect(() => {
    if (saved !== undefined) setThemePreference(saved)
  }, [saved])

  return {
    /** False until the saved preference has loaded. */
    isLoaded: profile !== undefined,
    preference: saved ?? DEFAULT_THEME_PREFERENCE,
    isSaving: mutation.isPending,
    save: (preference: ThemePreference) => {
      if (userId === undefined) return
      mutate({
        resource: 'profiles',
        id: userId,
        values: { preferred_theme: preference },
        // The cached profile changes at once, so the theme switches at once; Refine puts the old
        // value back when the save fails, and the effect above then switches the theme back.
        mutationMode: 'optimistic',
        successNotification: {
          type: 'success',
          message: `Theme set to ${THEME_LABELS[preference]}`,
        },
      })
    },
  }
}
