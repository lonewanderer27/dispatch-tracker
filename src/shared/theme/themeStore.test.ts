import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getThemePreference,
  setThemePreference,
  subscribeThemePreference,
} from '@/shared/theme/themeStore'
import { THEME_STORAGE_KEY } from '@/shared/theme/themeMode'

beforeEach(() => {
  localStorage.clear()
  setThemePreference('auto')
})

afterEach(() => {
  localStorage.clear()
  setThemePreference('auto')
})

describe('themeStore', () => {
  it('starts from the cached preference', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    vi.resetModules()
    const fresh = await import('@/shared/theme/themeStore')
    expect(fresh.getThemePreference()).toBe('dark')
  })

  it('changes the value, caches it and tells subscribers', () => {
    const listener = vi.fn()
    subscribeThemePreference(listener)
    setThemePreference('light')
    expect(getThemePreference()).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the value is the same', () => {
    const listener = vi.fn()
    subscribeThemePreference(listener)
    setThemePreference('auto')
    expect(listener).not.toHaveBeenCalled()
  })

  it('stops telling a subscriber that unsubscribed', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeThemePreference(listener)
    unsubscribe()
    setThemePreference('dark')
    expect(listener).not.toHaveBeenCalled()
  })
})
