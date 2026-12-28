import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import type { Cleaner } from '@/types/db'

function cleaner(id: string, first: string, last: string, middle: string | null = null): Cleaner {
  return { id, first_name: first, middle_name: middle, last_name: last }
}

const five = [
  cleaner('k1', 'Amy', 'Brown'),
  cleaner('k2', 'Ben', 'Clark'),
  cleaner('k3', 'Cal', 'Dunn'),
  cleaner('k4', 'Dee', 'Evans'),
  cleaner('k5', 'Eli', 'Ford'),
]

describe('PreferredCleanerTags', () => {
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
    const names = screen.getAllByText(/Adams|Brown/).map((tag) => tag.textContent)
    expect(names).toEqual(['Amy Lee Brown', 'Zed Adams'])
  })

  it('shows every cleaner, with no +N tag, however many there are', () => {
    render(<PreferredCleanerTags cleaners={five} />)
    for (const name of ['Amy Brown', 'Ben Clark', 'Cal Dunn', 'Dee Evans', 'Eli Ford']) {
      expect(screen.getByText(name)).toBeInTheDocument()
    }
    expect(screen.queryByText(/^\+\d+$/)).not.toBeInTheDocument()
  })

  it('wraps the tags in one container so they can flow onto the next line', () => {
    render(<PreferredCleanerTags cleaners={five} />)
    const container = screen.getByText('Amy Brown').parentElement
    if (!container) throw new Error('the tags have no container')
    expect(getComputedStyle(container).flexWrap).toBe('wrap')
  })

  it('stacks tags vertically one per row when vertical is set', () => {
    render(<PreferredCleanerTags cleaners={five} vertical />)
    const container = screen.getByText('Amy Brown').parentElement
    if (!container) throw new Error('the tags have no container')
    expect(getComputedStyle(container).flexDirection).toBe('column')
  })
})
