import type { AuthProvider } from '@refinedev/core'
import { supabase } from '@/shared/supabase'

interface Credentials {
  email: string
  password: string
}

/**
 * How long a signed-in user's identity (id, name, role) is reused. Access checks ask for it on every
 * button of a list, so it must not cost a request each time. A role change shows after this delay.
 */
const IDENTITY_TTL_MS = 30_000

let identityCache: { until: number; promise: Promise<IdentityInfo | null> } | null = null

/** Forgets the cached identity, so the next check reads it again (on sign-in and sign-out). */
export function clearIdentityCache() {
  identityCache = null
}

export interface IdentityInfo {
  id: string
  email: string | undefined
  name: string | undefined
  role: string | null
  roleId: string | null
  companyId: string | null
}

function cachedIdentity(): Promise<IdentityInfo | null> {
  const now = Date.now()
  if (identityCache && identityCache.until > now) return identityCache.promise
  const promise = loadIdentity()
  identityCache = { until: now + IDENTITY_TTL_MS, promise }
  // A failed lookup is not kept: the next check asks again.
  promise.catch(() => {
    identityCache = null
  })
  return promise
}

async function loadIdentity(): Promise<IdentityInfo | null> {
  const { data: userData } = await supabase.auth.getUser()
  const user = userData.user
  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, role_id, company_id, roles(name)')
    .eq('id', user.id)
    .maybeSingle()

  const displayName = profile?.display_name.trim() ?? ''
  return {
    id: user.id,
    email: user.email,
    name: displayName === '' ? user.email : displayName,
    // No role (a new sign-up, or a profile that did not load) stays "no role": it never falls back to User.
    role: profile?.roles?.name ?? null,
    roleId: profile?.role_id ?? null,
    companyId: profile?.company_id ?? null,
  }
}

export const authProvider = {
  login: async ({ email, password }: Credentials) => {
    clearIdentityCache()
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      return { success: false, error: { name: 'Login failed', message: error.message } }
    }
    return { success: true, redirectTo: '/' }
  },

  register: async ({ email, password }: Credentials) => {
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) {
      return { success: false, error: { name: 'Registration failed', message: error.message } }
    }
    if (!data.session) {
      // Only reached when email confirmation is enabled in supabase/config.jsonc.
      return {
        success: true,
        successNotification: {
          message: 'Check your email to confirm your account',
          description: 'Then sign in.',
        },
        redirectTo: '/login',
      }
    }
    return { success: true, redirectTo: '/' }
  },

  forgotPassword: async ({ email }: { email: string }) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/update-password`,
    })
    if (error) {
      return { success: false, error: { name: 'Reset failed', message: error.message } }
    }
    // The same message for every address: it must not reveal whether an account exists.
    return {
      success: true,
      successNotification: {
        message: 'Check your email',
        description: 'If an account exists for that address, we sent a link to reset the password.',
      },
      redirectTo: '/login',
    }
  },

  updatePassword: async ({ password }: { password: string }) => {
    // The recovery link signed the user in, so this updates the signed-in user.
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      return { success: false, error: { name: 'Update failed', message: error.message } }
    }
    return {
      success: true,
      successNotification: { message: 'Password updated', description: 'You are signed in.' },
      redirectTo: '/',
    }
  },

  logout: async () => {
    clearIdentityCache()
    const { error } = await supabase.auth.signOut()
    if (error) {
      return { success: false, error: { name: 'Logout failed', message: error.message } }
    }
    return { success: true, redirectTo: '/login' }
  },

  check: async () => {
    const { data } = await supabase.auth.getSession()
    if (data.session) return { authenticated: true }
    return {
      authenticated: false,
      redirectTo: '/login',
      logout: true,
      error: { name: 'Unauthenticated', message: 'Please sign in to continue.' },
    }
  },

  getIdentity: () => cachedIdentity(),

  onError: (error) => {
    const raw = (error as { statusCode?: unknown }).statusCode
    const status = typeof raw === 'number' || typeof raw === 'string' ? String(raw) : ''
    if (status === '401' || status === '403') {
      return Promise.resolve({ logout: true, redirectTo: '/login' })
    }
    return Promise.resolve({})
  },
} satisfies AuthProvider
