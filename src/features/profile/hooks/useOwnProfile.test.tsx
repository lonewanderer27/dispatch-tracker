import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useOwnProfile } from '@/features/profile/hooks/useOwnProfile'

const ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000001'
const SUPER_ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000003'

const mocks = vi.hoisted(() => ({
  useCan: vi.fn(),
  useGetIdentity: vi.fn(),
  useOne: vi.fn(),
  invalidate: vi.fn(),
  invalidateAuthStore: vi.fn(),
  fetchAuthUserEmail: vi.fn(),
  updateOwnDisplayName: vi.fn(),
  updateOwnEmail: vi.fn(),
  updateUserProfile: vi.fn(),
  clearIdentityCache: vi.fn(),
}))

vi.mock('@refinedev/core', () => ({
  useCan: (options: unknown) => mocks.useCan(options) as unknown,
  useGetIdentity: () => mocks.useGetIdentity() as unknown,
  useOne: (options: unknown) => mocks.useOne(options) as unknown,
  useInvalidate: () => mocks.invalidate,
  useInvalidateAuthStore: () => mocks.invalidateAuthStore,
}))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/shared/auth/identityCache', () => ({
  clearIdentityCache: () => {
    mocks.clearIdentityCache()
  },
}))
vi.mock('@/shared/auth/updateUserProfile', () => ({
  updateUserProfile: (...args: unknown[]) => mocks.updateUserProfile(...args) as unknown,
}))
vi.mock('@/features/profile/api/fetchAuthUserEmail', () => ({
  fetchAuthUserEmail: (...args: unknown[]) => mocks.fetchAuthUserEmail(...args) as unknown,
}))
vi.mock('@/features/profile/api/updateOwnDisplayName', () => ({
  updateOwnDisplayName: (...args: unknown[]) => mocks.updateOwnDisplayName(...args) as unknown,
}))
vi.mock('@/features/profile/api/updateOwnEmail', () => ({
  updateOwnEmail: (...args: unknown[]) => mocks.updateOwnEmail(...args) as unknown,
}))

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

const baseProfile = {
  id: 'u1',
  display_name: 'Local Admin',
  role_id: ADMIN_ROLE_ID,
  company_id: 'co1',
  preferred_time_zone: 'America/Edmonton',
  preferred_theme: 'auto',
  created_at: '2026-12-01T10:00:00+00:00',
  updated_at: '2026-12-02T10:00:00+00:00',
  roles: { name: 'Admin' },
  companies: { name: 'The Tidy Team', color_motif: 'rose' },
}

describe('useOwnProfile', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.useCan.mockReturnValue({ data: { can: false } })
    mocks.useGetIdentity.mockReturnValue({
      data: { id: 'u1', email: 'admin@example.com', roleId: ADMIN_ROLE_ID },
    })
    mocks.useOne.mockReturnValue({ result: baseProfile })
    mocks.fetchAuthUserEmail.mockResolvedValue({
      email: 'admin@example.com',
      pendingEmail: null,
    })
    mocks.updateOwnDisplayName.mockResolvedValue(undefined)
    mocks.updateOwnEmail.mockResolvedValue({ pendingEmail: 'new@example.com' })
    mocks.updateUserProfile.mockResolvedValue(undefined)
    mocks.invalidate.mockResolvedValue(undefined)
    mocks.invalidateAuthStore.mockResolvedValue(undefined)
  })

  it('loads the profile with role and company relations using liveMode off', async () => {
    const { result } = renderHook(() => useOwnProfile(), { wrapper: createWrapper() })

    await waitFor(() => {
      expect(result.current.isLoaded).toBe(true)
    })
    expect(mocks.useOne).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'profiles',
        id: 'u1',
        liveMode: 'off',
        meta: { select: '*, roles(name), companies(name, color_motif)' },
      }),
    )
    expect(result.current.email).toBe('admin@example.com')
    expect(result.current.canEditCompany).toBe(false)
  })

  it('saves display_name for non-Super Admin without calling updateOwnEmail when email is unchanged', async () => {
    const { result } = renderHook(() => useOwnProfile(), { wrapper: createWrapper() })
    await waitFor(() => {
      expect(result.current.isLoaded).toBe(true)
    })

    let saveResult: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      saveResult = await result.current.save({
        email: 'ADMIN@example.com',
        displayName: '  Ops Lead  ',
        companyId: 'co2',
      })
    })

    expect(saveResult).toEqual({ profileSaved: true, emailRequested: false })
    expect(mocks.updateOwnDisplayName).toHaveBeenCalledWith(
      { tag: 'client' },
      { id: 'u1', displayName: 'Ops Lead' },
    )
    expect(mocks.updateUserProfile).not.toHaveBeenCalled()
    expect(mocks.updateOwnEmail).not.toHaveBeenCalled()
    expect(mocks.clearIdentityCache).toHaveBeenCalledTimes(1)
    expect(mocks.invalidateAuthStore).toHaveBeenCalledTimes(1)
    expect(mocks.invalidate).toHaveBeenCalledWith({
      resource: 'profiles',
      invalidates: ['detail', 'list'],
    })
  })

  it('uses updateUserProfile when profiles edit permission is granted', async () => {
    mocks.useCan.mockReturnValue({ data: { can: true } })
    mocks.useGetIdentity.mockReturnValue({
      data: { id: 'u1', email: 'super@example.com', roleId: SUPER_ADMIN_ROLE_ID },
    })
    mocks.useOne.mockReturnValue({
      result: { ...baseProfile, role_id: SUPER_ADMIN_ROLE_ID, roles: { name: 'Super Admin' } },
    })
    mocks.fetchAuthUserEmail.mockResolvedValue({
      email: 'super@example.com',
      pendingEmail: null,
    })

    const { result } = renderHook(() => useOwnProfile(), { wrapper: createWrapper() })
    await waitFor(() => {
      expect(result.current.isLoaded).toBe(true)
    })
    expect(result.current.canEditCompany).toBe(true)

    let saveResult: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      saveResult = await result.current.save({
        email: 'super@example.com',
        displayName: 'Local Admin',
        companyId: 'co2',
      })
    })

    expect(saveResult).toEqual({ profileSaved: true, emailRequested: false })
    expect(mocks.updateUserProfile).toHaveBeenCalledWith(
      { tag: 'client' },
      {
        id: 'u1',
        displayName: 'Local Admin',
        roleId: SUPER_ADMIN_ROLE_ID,
        companyId: 'co2',
      },
    )
    expect(mocks.updateOwnDisplayName).not.toHaveBeenCalled()
  })

  it('requests email confirmation when email changes and skips profile write when profile is unchanged', async () => {
    const { result } = renderHook(() => useOwnProfile(), { wrapper: createWrapper() })
    await waitFor(() => {
      expect(result.current.isLoaded).toBe(true)
    })

    let saveResult: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      saveResult = await result.current.save({
        email: 'new@example.com',
        displayName: 'Local Admin',
        companyId: 'co1',
      })
    })

    expect(saveResult).toEqual({ profileSaved: false, emailRequested: true })
    expect(mocks.updateOwnEmail).toHaveBeenCalledWith(
      { tag: 'client' },
      'new@example.com',
      `${window.location.origin}/profile`,
    )
    expect(mocks.updateOwnDisplayName).not.toHaveBeenCalled()
    expect(mocks.clearIdentityCache).toHaveBeenCalledTimes(1)
  })

  it('returns false/false without network calls when nothing changed', async () => {
    const { result } = renderHook(() => useOwnProfile(), { wrapper: createWrapper() })
    await waitFor(() => {
      expect(result.current.isLoaded).toBe(true)
    })

    let saveResult: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      saveResult = await result.current.save({
        email: 'admin@example.com',
        displayName: 'Local Admin',
        companyId: 'co1',
      })
    })

    expect(saveResult).toEqual({ profileSaved: false, emailRequested: false })
    expect(mocks.updateOwnDisplayName).not.toHaveBeenCalled()
    expect(mocks.updateOwnEmail).not.toHaveBeenCalled()
  })
})
