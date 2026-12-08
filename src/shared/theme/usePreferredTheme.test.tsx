import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getThemePreference, setThemePreference } from '@/shared/theme/themeStore'
import { usePreferredTheme } from '@/shared/theme/usePreferredTheme'

const useGetIdentity = vi.fn()
const useOne = vi.fn()
const useUpdate = vi.fn()
const mutate = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
  useOne: (options: unknown) => useOne(options) as unknown,
  useUpdate: () => useUpdate() as unknown,
}))

beforeEach(() => {
  localStorage.clear()
  setThemePreference('auto')
  useGetIdentity.mockReturnValue({ data: { id: 'u1' } })
  useOne.mockReturnValue({ result: { preferred_theme: 'dark' } })
  useUpdate.mockReturnValue({ mutate, mutation: { isPending: false } })
})

describe('usePreferredTheme', () => {
  it('returns the saved preference once the profile has loaded', () => {
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('dark')
    expect(result.current.isLoaded).toBe(true)
    expect(useOne).toHaveBeenCalledWith(expect.objectContaining({ resource: 'profiles', id: 'u1' }))
  })

  it('copies the saved preference into the theme store', () => {
    renderHook(() => usePreferredTheme())
    expect(getThemePreference()).toBe('dark')
  })

  it('is auto, not loaded, and leaves the store alone before the profile arrives', () => {
    setThemePreference('light')
    useOne.mockReturnValue({ result: undefined })
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('auto')
    expect(result.current.isLoaded).toBe(false)
    expect(getThemePreference()).toBe('light')
  })

  it('treats an unknown saved value as auto', () => {
    useOne.mockReturnValue({ result: { preferred_theme: 'sepia' } })
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('auto')
  })

  it('saves the new preference on the signed-in user profile, optimistically', () => {
    const { result } = renderHook(() => usePreferredTheme())
    result.current.save('light')
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'profiles',
        id: 'u1',
        values: { preferred_theme: 'light' },
        mutationMode: 'optimistic',
      }),
    )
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
