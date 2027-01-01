import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getThemePreference, setThemePreference } from '@/shared/theme/themeStore'
import { usePreferredTheme } from '@/shared/theme/usePreferredTheme'

const useGetIdentity = vi.fn()
const invalidateAuthStore = vi.fn()
const useUpdate = vi.fn()
const mutate = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
  useInvalidateAuthStore: () => invalidateAuthStore,
  useUpdate: () => useUpdate() as unknown,
}))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  setThemePreference('auto')
  useGetIdentity.mockReturnValue({ data: { id: 'u1', preferredTheme: 'dark' } })
  useUpdate.mockReturnValue({ mutate, mutation: { isPending: false } })
})

describe('usePreferredTheme', () => {
  it('returns the saved preference once the identity has loaded', () => {
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('dark')
    expect(result.current.isLoaded).toBe(true)
  })

  it('copies the saved preference into the theme store', () => {
    renderHook(() => usePreferredTheme())
    expect(getThemePreference()).toBe('dark')
  })

  it('is auto, not loaded, and leaves the store alone before the identity arrives', () => {
    setThemePreference('light')
    useGetIdentity.mockReturnValue({ data: undefined })
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('auto')
    expect(result.current.isLoaded).toBe(false)
    expect(getThemePreference()).toBe('light')
  })

  it('treats an unknown saved value as auto', () => {
    useGetIdentity.mockReturnValue({ data: { id: 'u1', preferredTheme: 'sepia' } })
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('auto')
  })

  it('saves the new preference optimistically and refreshes auth identity on success', () => {
    const { result } = renderHook(() => usePreferredTheme())
    result.current.save('light')
    expect(getThemePreference()).toBe('light')
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'profiles',
        id: 'u1',
        values: { preferred_theme: 'light' },
        mutationMode: 'optimistic',
      }),
      expect.objectContaining({
        onSuccess: expect.any(Function) as unknown,
        onError: expect.any(Function) as unknown,
      }),
    )
    const callbacks = mutate.mock.calls[0]?.[1] as {
      onSuccess?: () => void
      onError?: () => void
    }
    callbacks.onSuccess?.()
    expect(invalidateAuthStore).toHaveBeenCalledTimes(1)
    callbacks.onError?.()
    expect(getThemePreference()).toBe('dark')
  })

  it('does not save before the user is known', () => {
    useGetIdentity.mockReturnValue({ data: undefined })
    const { result } = renderHook(() => usePreferredTheme())
    result.current.save('light')
    expect(mutate).not.toHaveBeenCalled()
  })

  it('reports saving while the update is running', () => {
    useUpdate.mockReturnValue({ mutate, mutation: { isPending: true } })
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.isSaving).toBe(true)
  })
})
