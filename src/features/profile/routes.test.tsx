import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { profileFeature } from '@/features/profile/routes'

vi.mock('@/features/profile/pages/ProfileShow', () => ({
  ProfileShow: () => <h1>Profile page</h1>,
}))

describe('profile routes', () => {
  it('opens the profile page at /profile', () => {
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <Routes>{profileFeature.routes}</Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Profile page' })).toBeInTheDocument()
  })

  it('is hidden from the sidebar', () => {
    expect(profileFeature.resource.meta?.hide).toBe(true)
  })
})
