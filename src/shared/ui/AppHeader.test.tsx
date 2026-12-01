import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppHeader } from '@/shared/ui/AppHeader'

const useGetIdentity = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
}))

function renderHeader() {
  return render(
    <MemoryRouter initialEntries={['/cleaning-jobs']}>
      <Routes>
        <Route path="/cleaning-jobs" element={<AppHeader />} />
        <Route path="/profile" element={<h1>Profile page</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AppHeader', () => {
  beforeEach(() => {
    useGetIdentity.mockReset()
  })

  it('shows the user name as a button that opens the profile page', async () => {
    useGetIdentity.mockReturnValue({ data: { name: 'Jane Cleaner' } })
    renderHeader()
    await userEvent.click(screen.getByRole('button', { name: 'Jane Cleaner' }))
    expect(screen.getByRole('heading', { name: 'Profile page' })).toBeInTheDocument()
  })

  it('is the 48px top bar that matches the sidebar brand row', () => {
    useGetIdentity.mockReturnValue({ data: { name: 'Jane Cleaner' } })
    renderHeader()
    expect(screen.getByRole('banner').style.height).toBe('var(--chrome-row-height)')
  })

  it('renders nothing until the identity has a name', () => {
    useGetIdentity.mockReturnValue({ data: undefined })
    const { container } = renderHeader()
    expect(container).toBeEmptyDOMElement()
  })
})
