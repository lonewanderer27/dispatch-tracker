import { useEffect } from 'react'
import { useGetIdentity, useInvalidateAuthStore, useUpdate } from '@refinedev/core'
import { clearIdentityCache, type IdentityInfo } from '@/shared/auth/identityCache'
import {
  DEFAULT_THEME_PREFERENCE,
  THEME_LABELS,
  toThemePreference,
  type ThemePreference,
} from '@/shared/theme/themeMode'
import { getThemePreference, setThemePreference } from '@/shared/theme/themeStore'
import type { Profile } from '@/types/db'

/**
 * Reads and saves profiles.preferred_theme for the signed-in user. Whenever the saved value is
 * known it is copied into the theme store, which is what actually changes the colours.
 */
export function usePreferredTheme() {
  const { data: identity } = useGetIdentity<IdentityInfo | null>()
  const userId = identity?.id
  const invalidateAuthStore = useInvalidateAuthStore()
  const { mutate, mutation } = useUpdate<Profile>()

  const saved: ThemePreference | undefined =
    identity === undefined ? undefined : toThemePreference(identity?.preferredTheme)

  useEffect(() => {
    if (saved !== undefined) setThemePreference(saved)
  }, [saved])

  return {
    /** False until the identity (with saved preference) has loaded. */
    isLoaded: identity !== undefined,
    preference: saved ?? DEFAULT_THEME_PREFERENCE,
    isSaving: mutation.isPending,
    save: (preference: ThemePreference) => {
      if (userId === undefined) return
      const previous = getThemePreference()
      setThemePreference(preference)
      mutate(
        {
          resource: 'profiles',
          id: userId,
          values: { preferred_theme: preference },
          mutationMode: 'optimistic',
          successNotification: {
            type: 'success',
            message: `Theme set to ${THEME_LABELS[preference]}`,
          },
        },
        {
          onSuccess: () => {
            clearIdentityCache()
            void invalidateAuthStore()
          },
          onError: () => {
            setThemePreference(previous)
          },
        },
      )
    },
  }
}
