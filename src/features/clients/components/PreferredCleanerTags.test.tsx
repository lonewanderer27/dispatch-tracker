import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import type { Cleaner } from '@/types/db'

function cleaner(id: string, first: string, last: string, middle: string | null = null): Cleaner {
  return { id, first_name: first, middle_name: middle, last_name: last }
}

// The hidden measure copy duplicates every tag's text, so visible tags are the ones outside it.
function visibleTexts(name: RegExp): string[] {
  return screen
    .getAllByText(name)
    .filter((el) => !el.closest('[data-measure]'))
    .map((el) => el.textContent)
}

const five = [
  cleaner('k1', 'Amy', 'Brown'),
  cleaner('k2', 'Ben', 'Clark'),
  cleaner('k3', 'Cal', 'Dunn'),
  cleaner('k4', 'Dee', 'Evans'),
  cleaner('k5', 'Eli', 'Ford'),
]

describe('PreferredCleanerTags', () => {
  beforeEach(() => {
    // jsdom has no layout: every tag and the +N tag are 100px, and the cell is 250px wide.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(250)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows a dash when there are no preferred cleaners', () => {
    render(<PreferredCleanerTags cleaners={[]} />)
    expect(screen.getByText('-')).toBeInTheDocument()
  })

  it('shows each cleaner by full name in name order', () => {
    render(
      <PreferredCleanerTags
        cleaners={[cleaner('k2', 'Zed', 'Adams'), cleaner('k1', 'Amy', 'Brown', 'Lee')]}
      />,
    )
    expect(visibleTexts(/Adams|Brown/)).toEqual(['Amy Lee Brown', 'Zed Adams'])
    expect(visibleTexts(/^\+/)).toEqual([])
  })

  it('shows every name when they all fit, with no +N tag', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
    render(<PreferredCleanerTags cleaners={five.slice(0, 3)} />)
    expect(visibleTexts(/ Dunn| Brown| Clark/)).toHaveLength(3)
    expect(visibleTexts(/^\+/)).toEqual([])
  })

  it('shows as many names as the width allows and a +N tag for the rest', async () => {
    // 250px fits one 100px tag, a 4px gap and the 100px +N tag, but not two.
    render(<PreferredCleanerTags cleaners={five} />)
    expect(visibleTexts(/ Brown| Clark| Dunn| Evans| Ford/)).toEqual(['Amy Brown'])
    expect(visibleTexts(/^\+/)).toEqual(['+4'])
    const plus = screen.getAllByText('+4').find((el) => !el.closest('[data-measure]'))
    if (!plus) throw new Error('the visible +4 tag is missing')
    await userEvent.hover(plus)
    expect(await screen.findByText('Ben Clark, Cal Dunn, Dee Evans, Eli Ford')).toBeInTheDocument()
  })
})
