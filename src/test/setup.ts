import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.useRealTimers()
  window.localStorage.clear()
  document.body.innerHTML = ''
  document.title = ''
})

// Drain queued MessageChannel macrotasks (e.g. rc-overflow batching) before jsdom tears down `window`.
afterAll(
  () =>
    new Promise<void>((resolve) => {
      if (typeof MessageChannel === 'undefined') {
        setTimeout(resolve, 0)
        return
      }
      const channel = new MessageChannel()
      channel.port1.onmessage = () => {
        channel.port1.close()
        setTimeout(resolve, 0)
      }
      channel.port2.postMessage(undefined)
    }),
)

// antd and Refine read matchMedia during layout; jsdom does not implement it.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }),
})

// The list sizes its table from the page's layout; jsdom does not implement ResizeObserver.
Object.defineProperty(window, 'ResizeObserver', {
  writable: true,
  value: class {
    observe() {
      /* no layout in jsdom */
    }
    unobserve() {
      /* no layout in jsdom */
    }
    disconnect() {
      /* no layout in jsdom */
    }
  },
})
