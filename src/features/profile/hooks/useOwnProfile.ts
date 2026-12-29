import { useState } from 'react'
import {
  useCan,
  useGetIdentity,
  useInvalidate,
  useInvalidateAuthStore,
  useOne,
} from '@refinedev/core'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchAuthUserEmail } from '@/features/profile/api/fetchAuthUserEmail'
import { updateOwnDisplayName } from '@/features/profile/api/updateOwnDisplayName'
import { updateOwnEmail } from '@/features/profile/api/updateOwnEmail'
import { clearIdentityCache, type IdentityInfo } from '@/shared/auth/identityCache'
import { updateUserProfile } from '@/shared/auth/updateUserProfile'
import { supabase } from '@/shared/supabase'
import type { UserRow } from '@/types/db'

export interface SaveOwnProfileInput {
  email: string
  displayName: string
  companyId: string | null
}

export interface SaveOwnProfileResult {
  profileSaved: boolean
  emailRequested: boolean
}

/**
 * Loads the signed-in user's profile (including role and company details) and Auth email state,
 * and saves changes to Nickname, Email (via Auth confirmation), and Company (Super Admin only).
 */
export function useOwnProfile() {
  const { data: identity } = useGetIdentity<IdentityInfo>()
  const userId = identity?.id
  const invalidate = useInvalidate()
  const invalidateAuthStore = useInvalidateAuthStore()
  const queryClient = useQueryClient()
  const [isSaving, setIsSaving] = useState(false)

  const { result: profile } = useOne<UserRow>({
    resource: 'profiles',
    id: userId,
    // ProfileShow also runs usePreferredTimeZone; keep this read liveMode: 'off' so profiles
    // never opens a second realtime channel.
    liveMode: 'off',
    meta: { select: '*, roles(name), companies(name, color_motif)' },
    queryOptions: { enabled: userId !== undefined },
  })

  const authEmailQuery = useQuery({
    queryKey: ['profile', 'auth-email', userId],
    queryFn: () => fetchAuthUserEmail(supabase),
    enabled: userId !== undefined,
  })

  const { data: canEditProfiles } = useCan({ resource: 'profiles', action: 'edit' })
  const email = authEmailQuery.data?.email ?? identity?.email ?? ''
  const pendingEmail = authEmailQuery.data?.pendingEmail ?? null
  const canEditCompany = canEditProfiles?.can === true
  const isLoaded = profile !== undefined && authEmailQuery.data !== undefined

  async function save(input: SaveOwnProfileInput): Promise<SaveOwnProfileResult> {
    if (userId === undefined || profile === undefined) {
      throw new Error('Profile is still loading')
    }

    const trimmedEmail = input.email.trim()
    const trimmedDisplayName = input.displayName.trim()
    const nextCompanyId = canEditCompany ? input.companyId : profile.company_id
    const emailChanged = trimmedEmail.toLowerCase() !== email.toLowerCase()
    const displayNameChanged = trimmedDisplayName !== profile.display_name
    const companyChanged = canEditCompany && nextCompanyId !== profile.company_id
    const profileChanged = displayNameChanged || companyChanged

    if (!emailChanged && !profileChanged) {
      return { profileSaved: false, emailRequested: false }
    }

    setIsSaving(true)
    try {
      if (profileChanged) {
        if (canEditCompany && profile.role_id) {
          await updateUserProfile(supabase, {
            id: userId,
            displayName: trimmedDisplayName,
            roleId: profile.role_id,
            companyId: nextCompanyId,
          })
        } else {
          await updateOwnDisplayName(supabase, {
            id: userId,
            displayName: trimmedDisplayName,
          })
        }
        clearIdentityCache()
        await Promise.all([
          invalidateAuthStore(),
          invalidate({ resource: 'profiles', invalidates: ['detail', 'list'] }),
        ])
      }

      if (emailChanged) {
        await updateOwnEmail(supabase, trimmedEmail, `${window.location.origin}/profile`)
        clearIdentityCache()
        await Promise.all([
          invalidateAuthStore(),
          queryClient.invalidateQueries({ queryKey: ['profile', 'auth-email', userId] }),
        ])
      }

      return { profileSaved: profileChanged, emailRequested: emailChanged }
    } finally {
      setIsSaving(false)
    }
  }

  return {
    isLoaded,
    profile,
    email,
    pendingEmail,
    canEditCompany,
    isSaving,
    save,
  }
}
