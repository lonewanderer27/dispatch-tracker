import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = {
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  getSession: vi.fn(),
  getUser: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
}
const maybeSingle = vi.fn()

vi.mock('@/shared/supabase', () => ({
  supabase: {
    auth,
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle }),
      }),
    }),
  },
}))

// Imported after the mock is registered.
const { authProvider, clearIdentityCache } = await import('@/app/providers/authProvider')

describe('authProvider', () => {
  beforeEach(() => {
    clearIdentityCache()
    vi.clearAllMocks()
  })

  it('login returns success and redirects home on valid credentials', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: null })
    const res = await authProvider.login({ email: 'a@b.co', password: 'secret-pass' })
    expect(res).toEqual({ success: true, redirectTo: '/' })
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'a@b.co',
      password: 'secret-pass',
    })
  })

  it('login surfaces the supabase error message', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { message: 'Invalid login credentials' },
    })
    const res = await authProvider.login({ email: 'a@b.co', password: 'wrong' })
    expect(res.success).toBe(false)
    expect(res.error?.message).toBe('Invalid login credentials')
  })

  it('register returns success with a session', async () => {
    auth.signUp.mockResolvedValue({ data: { session: { access_token: 'x' } }, error: null })
    const res = await authProvider.register({ email: 'n@b.co', password: 'long-enough-1' })
    expect(res).toEqual({ success: true, redirectTo: '/' })
  })

  it('register asks for email confirmation when there is no session', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null })
    const res = await authProvider.register({ email: 'n@b.co', password: 'long-enough-1' })
    expect(res.redirectTo).toBe('/login')
    expect(res.successNotification?.message).toContain('Check your email')
  })

  it('check reports unauthenticated when there is no session', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } })
    const res = await authProvider.check()
    expect(res.authenticated).toBe(false)
    expect(res.redirectTo).toBe('/login')
  })

  it('check reports authenticated when a session exists', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { access_token: 'x' } } })
    const res = await authProvider.check()
    expect(res).toEqual({ authenticated: true })
  })

  it('getIdentity merges the auth user with the profile row', async () => {
    auth.getUser.mockResolvedValue({
      data: { user: { id: 'u1', email: 'u@b.co' } },
    })
    maybeSingle.mockResolvedValue({
      data: {
        display_name: 'Ada',
        role_id: '30000000-0000-0000-0000-000000000001',
        company_id: 'b0000000-0000-0000-0000-000000000001',
        preferred_time_zone: 'America/Edmonton',
        preferred_theme: 'dark',
        roles: { name: 'Admin' },
      },
      error: null,
    })
    const id = await authProvider.getIdentity()
    expect(id).toEqual({
      id: 'u1',
      email: 'u@b.co',
      name: 'Ada',
      role: 'Admin',
      roleId: '30000000-0000-0000-0000-000000000001',
      companyId: 'b0000000-0000-0000-0000-000000000001',
      preferredTimeZone: 'America/Edmonton',
      preferredTheme: 'dark',
    })
  })

  it('getIdentity reports no role for a profile without one', async () => {
    auth.getUser.mockResolvedValue({
      data: { user: { id: 'u2', email: 'n@b.co' } },
    })
    maybeSingle.mockResolvedValue({
      data: {
        display_name: '',
        role_id: null,
        company_id: null,
        preferred_time_zone: null,
        preferred_theme: null,
        roles: null,
      },
      error: null,
    })
    expect(await authProvider.getIdentity()).toEqual({
      id: 'u2',
      email: 'n@b.co',
      name: 'n@b.co',
      role: null,
      roleId: null,
      companyId: null,
      preferredTimeZone: null,
      preferredTheme: null,
    })
  })

  it('getIdentity never falls back to a role when the profile is missing', async () => {
    auth.getUser.mockResolvedValue({
      data: { user: { id: 'u3', email: 'm@b.co' } },
    })
    maybeSingle.mockResolvedValue({ data: null, error: null })
    expect(await authProvider.getIdentity()).toMatchObject({
      role: null,
      roleId: null,
      companyId: null,
    })
  })

  it('getIdentity returns null when signed out', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null } })
    expect(await authProvider.getIdentity()).toBeNull()
  })

  it('logout returns success and redirects to /login', async () => {
    auth.signOut.mockResolvedValue({ error: null })
    expect(await authProvider.logout()).toEqual({ success: true, redirectTo: '/login' })
  })

  it('forgotPassword asks for a reset email that returns to /update-password', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null })
    const res = await authProvider.forgotPassword({ email: 'a@b.co' })
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('a@b.co', {
      redirectTo: `${window.location.origin}/update-password`,
    })
    expect(res.success).toBe(true)
    expect(res.redirectTo).toBe('/login')
    expect(res.successNotification?.message).toBe('Check your email')
  })

  it('forgotPassword surfaces the supabase error message', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({
      data: {},
      error: { message: 'Email rate limit exceeded' },
    })
    const res = await authProvider.forgotPassword({ email: 'a@b.co' })
    expect(res.success).toBe(false)
    expect(res.error?.message).toBe('Email rate limit exceeded')
  })

  it('updatePassword sets the new password and redirects home', async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: null })
    const res = await authProvider.updatePassword({ password: 'a-new-password-456' })
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'a-new-password-456' })
    expect(res.success).toBe(true)
    expect(res.redirectTo).toBe('/')
  })

  it('updatePassword surfaces the supabase error message', async () => {
    auth.updateUser.mockResolvedValue({
      data: {},
      error: { message: 'Auth session missing!' },
    })
    const res = await authProvider.updatePassword({ password: 'a-new-password-456' })
    expect(res.success).toBe(false)
    expect(res.error?.message).toBe('Auth session missing!')
  })

  it('onError logs out on 401 and 403, and ignores other errors', async () => {
    expect(await authProvider.onError({ statusCode: 401 })).toEqual({
      logout: true,
      redirectTo: '/login',
    })
    expect(await authProvider.onError({ statusCode: '403' })).toEqual({
      logout: true,
      redirectTo: '/login',
    })
    expect(await authProvider.onError({ statusCode: 500 })).toEqual({})
  })
})
