import type { AuthProvider } from '@refinedev/core'
import {
  clearIdentityCache,
  getCachedIdentity,
  type IdentityInfo,
} from '@/shared/auth/identityCache'
import { supabase } from '@/shared/supabase'

export { clearIdentityCache, type IdentityInfo }

interface Credentials {
  email: string
  password: string
}

async function loadIdentity(): Promise<IdentityInfo | null> {
  const { data: userData } = await supabase.auth.getUser()
  const user = userData.user
  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, role_id, company_id, preferred_time_zone, preferred_theme, roles(name)')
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
    preferredTimeZone: profile?.preferred_time_zone ?? null,
    preferredTheme: profile?.preferred_theme ?? null,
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

  getIdentity: () => getCachedIdentity(loadIdentity),

  onError: (error) => {
    const raw = (error as { statusCode?: unknown }).statusCode
    const status = typeof raw === 'number' || typeof raw === 'string' ? String(raw) : ''
    if (status === '401' || status === '403') {
      return Promise.resolve({ logout: true, redirectTo: '/login' })
    }
    return Promise.resolve({})
  },
} satisfies AuthProvider
