import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FitTags, type FitTag } from '@/shared/ui/FitTags'

// The hidden measure copy duplicates every tag's text, so visible tags are the ones outside it.
function visibleTexts(name: RegExp): string[] {
  return screen
    .getAllByText(name)
    .filter((el) => !el.closest('[data-measure]'))
    .map((el) => el.textContent)
}

const five: FitTag[] = ['Amy', 'Ben', 'Cal', 'Dee', 'Eli'].map((label, i) => ({
  id: `k${String(i + 1)}`,
  label,
  title: `${label} Full`,
}))

describe('FitTags', () => {
  beforeEach(() => {
    // jsdom has no layout: every tag and the +N tag are 100px, and the cell is 250px wide.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(250)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders nothing for an empty list', () => {
    const { container } = render(<FitTags tags={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows every tag when they all fit, with no +N tag', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
    render(<FitTags tags={five.slice(0, 3)} />)
    expect(visibleTexts(/^(Amy|Ben|Cal)$/)).toEqual(['Amy', 'Ben', 'Cal'])
    expect(visibleTexts(/^\+/)).toEqual([])
  })

  it('shows as many tags as the width allows and a +N tag for the rest', async () => {
    // 250px fits one 100px tag, a 4px gap and the 100px +N tag, but not two.
    render(<FitTags tags={five} />)
    expect(visibleTexts(/^(Amy|Ben|Cal|Dee|Eli)$/)).toEqual(['Amy'])
    expect(visibleTexts(/^\+/)).toEqual(['+4'])
    const plus = screen.getAllByText('+4').find((el) => !el.closest('[data-measure]'))
    if (!plus) throw new Error('the visible +4 tag is missing')
    await userEvent.hover(plus)
    expect(await screen.findByText('Ben Full, Cal Full, Dee Full, Eli Full')).toBeInTheDocument()
  })

  it('names a tag by its title, and falls back to the label when there is no title', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
    render(
      <>
        <FitTags tags={[{ id: 'a', label: 'Zed', title: 'Zed Adams' }]} />
        <FitTags tags={[{ id: 'b', label: 'Yul' }]} />
      </>,
    )
    expect(screen.getByLabelText('Zed Adams')).toHaveTextContent('Zed')
    expect(visibleTexts(/^Yul$/)).toEqual(['Yul'])
    expect(screen.queryByLabelText('Yul')).toBeNull()
  })
})
