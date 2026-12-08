import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ThemeSync } from '@/app/ThemeSync'

const usePreferredTheme = vi.fn()

vi.mock('@/shared/theme/usePreferredTheme', () => ({
  usePreferredTheme: () => usePreferredTheme() as unknown,
}))

describe('ThemeSync', () => {
  it('loads the saved theme and renders nothing', () => {
    const { container } = render(<ThemeSync />)
    expect(usePreferredTheme).toHaveBeenCalledTimes(1)
    expect(container).toBeEmptyDOMElement()
  })
})
