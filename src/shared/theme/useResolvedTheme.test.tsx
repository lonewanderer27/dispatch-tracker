import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setThemePreference } from '@/shared/theme/themeStore'
import { useResolvedTheme } from '@/shared/theme/useResolvedTheme'

const originalMatchMedia = window.matchMedia.bind(window)

// A matchMedia whose "dark" answer the test can flip, telling the listeners like a real device.
function mockDevice(initiallyDark: boolean) {
  let dark = initiallyDark
  const listeners = new Set<() => void>()
  window.matchMedia = ((query: string) => ({
    get matches() {
      return dark
    },
    media: query,
    addEventListener: (_type: string, listener: () => void) => {
      listeners.add(listener)
    },
    removeEventListener: (_type: string, listener: () => void) => {
      listeners.delete(listener)
    },
  })) as unknown as typeof window.matchMedia
  return {
    setDark: (value: boolean) => {
      dark = value
      listeners.forEach((listener) => {
        listener()
      })
    },
  }
}

beforeEach(() => {
  localStorage.clear()
  setThemePreference('auto')
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
  delete document.documentElement.dataset.theme
})

describe('useResolvedTheme', () => {
  it('auto follows a dark device and marks <html>', () => {
    mockDevice(true)
    const { result } = renderHook(() => useResolvedTheme())
    expect(result.current).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('auto follows the device live when it switches while the app is open', () => {
    const device = mockDevice(false)
    const { result } = renderHook(() => useResolvedTheme())
    expect(result.current).toBe('light')
    act(() => {
      device.setDark(true)
    })
    expect(result.current).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('light ignores a dark device', () => {
    mockDevice(true)
    setThemePreference('light')
    const { result } = renderHook(() => useResolvedTheme())
    expect(result.current).toBe('light')
  })

  it('changes when the preference changes', () => {
    mockDevice(false)
    const { result } = renderHook(() => useResolvedTheme())
    expect(result.current).toBe('light')
    act(() => {
      setThemePreference('dark')
    })
    expect(result.current).toBe('dark')
  })
})
