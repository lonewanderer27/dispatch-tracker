import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppHeader } from '@/shared/ui/AppHeader'

const useGetIdentity = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
}))

function renderHeader() {
  return render(
    <MemoryRouter>
      <AppHeader />
    </MemoryRouter>,
  )
}

describe('AppHeader', () => {
  beforeEach(() => {
    useGetIdentity.mockReset()
  })

  it('shows the user name as a link to the profile page', () => {
    useGetIdentity.mockReturnValue({ data: { name: 'Jane Cleaner' } })
    renderHeader()
    expect(screen.getByRole('link', { name: 'Jane Cleaner' })).toHaveAttribute('href', '/profile')
  })

  it('renders nothing until the identity has a name', () => {
    useGetIdentity.mockReturnValue({ data: undefined })
    const { container } = renderHeader()
    expect(container).toBeEmptyDOMElement()
  })
})
