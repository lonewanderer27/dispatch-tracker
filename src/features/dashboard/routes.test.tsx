import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { MemoryRouter, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { dashboardFeature } from '@/features/dashboard/routes'

vi.mock('@/features/dashboard/pages/DashboardPage', () => ({
  DashboardPage: () => <h1>Dashboard screen</h1>,
}))

describe('dashboard routes', () => {
  it('declares the dashboard resource and mounts DashboardPage at /', async () => {
    expect(dashboardFeature.resource).toMatchObject({
      name: 'dashboard',
      list: '/',
      meta: { label: 'Dashboard' },
    })

    render(
      <MemoryRouter initialEntries={['/']}>
        <Suspense fallback={null}>
          <Routes>{dashboardFeature.routes}</Routes>
        </Suspense>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Dashboard screen' })).toBeInTheDocument()
  })
})
