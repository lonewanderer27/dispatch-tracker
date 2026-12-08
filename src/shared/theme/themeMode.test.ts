import { beforeEach, describe, expect, it } from 'vitest'
import {
  readStoredThemePreference,
  resolveThemeMode,
  THEME_STORAGE_KEY,
  toThemePreference,
  writeStoredThemePreference,
} from '@/shared/theme/themeMode'

describe('toThemePreference', () => {
  it('keeps a known value', () => {
    expect(toThemePreference('dark')).toBe('dark')
    expect(toThemePreference('light')).toBe('light')
    expect(toThemePreference('auto')).toBe('auto')
  })

  it('falls back to auto for anything else', () => {
    for (const value of ['sepia', 'Dark', '', null, undefined, 3]) {
      expect(toThemePreference(value)).toBe('auto')
    }
  })
})

describe('resolveThemeMode', () => {
  it('auto follows the device', () => {
    expect(resolveThemeMode('auto', true)).toBe('dark')
    expect(resolveThemeMode('auto', false)).toBe('light')
  })

  it('light and dark ignore the device', () => {
    expect(resolveThemeMode('light', true)).toBe('light')
    expect(resolveThemeMode('dark', false)).toBe('dark')
  })
})

describe('stored preference', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('is auto when nothing is stored', () => {
    expect(readStoredThemePreference()).toBe('auto')
  })

  it('reads back what was written', () => {
    writeStoredThemePreference('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(readStoredThemePreference()).toBe('dark')
  })

  it('treats an unknown stored value as auto', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia')
    expect(readStoredThemePreference()).toBe('auto')
  })

  it('does not throw when storage is unavailable', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(readStoredThemePreference(broken)).toBe('auto')
    expect(() => {
      writeStoredThemePreference('dark', broken)
    }).not.toThrow()
  })
})
