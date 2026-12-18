import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { MemoryRouter, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { profileFeature } from '@/features/profile/routes'

vi.mock('@/features/profile/pages/ProfileShow', () => ({
  ProfileShow: () => <h1>Profile page</h1>,
}))

describe('profile routes', () => {
  it('opens the profile page at /profile', async () => {
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <Suspense fallback={null}>
          <Routes>{profileFeature.routes}</Routes>
        </Suspense>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Profile page' })).toBeInTheDocument()
  })

  it('is hidden from the sidebar', () => {
    expect(profileFeature.resource.meta?.hide).toBe(true)
  })
})
