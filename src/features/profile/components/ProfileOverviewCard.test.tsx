import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProfileOverviewCard } from '@/features/profile/components/ProfileOverviewCard'
import type { UserRow } from '@/types/db'

const ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000001'
const SUPER_ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000003'

const baseProfile: UserRow = {
  id: 'u1',
  display_name: 'Local Admin',
  role_id: ADMIN_ROLE_ID,
  company_id: 'co1',
  preferred_time_zone: 'UTC',
  preferred_theme: 'auto',
  created_at: '2026-12-01T10:00:00+00:00',
  updated_at: '2026-12-02T14:30:00+00:00',
  roles: { name: 'Admin' },
  companies: { name: 'The Tidy Team', color_motif: 'rose' },
}

describe('ProfileOverviewCard', () => {
  it('shows a loading skeleton until loaded', () => {
    render(<ProfileOverviewCard isLoaded={false} profile={undefined} email="" timeZone="UTC" />)
    expect(screen.getByTestId('profile-overview-loading')).toBeInTheDocument()
  })

  it('shows nickname, email, role tag, company tag, and formatted timestamps', () => {
    render(
      <ProfileOverviewCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        timeZone="UTC"
      />,
    )

    expect(screen.getByTestId('profile-overview-name')).toHaveTextContent('Local Admin')
    expect(screen.getByTestId('profile-overview-email')).toHaveTextContent('admin@example.com')
    expect(screen.getByTestId('profile-role')).toHaveTextContent('Admin')
    expect(screen.getByTestId('profile-company')).toHaveTextContent('The Tidy Team')
    expect(screen.getByText('Created')).toBeInTheDocument()
    expect(screen.getByText('Last Updated')).toBeInTheDocument()
    expect(screen.getByTestId('profile-created-at')).toHaveTextContent('Tue 1 Dec 2026, 10:00 AM')
    expect(screen.getByTestId('profile-updated-at')).toHaveTextContent('Wed 2 Dec 2026, 2:30 PM')
  })

  it('falls back to email as heading and shows No company / Super Admin tag when applicable', () => {
    render(
      <ProfileOverviewCard
        isLoaded
        profile={{
          ...baseProfile,
          display_name: '',
          role_id: SUPER_ADMIN_ROLE_ID,
          company_id: null,
          roles: { name: 'Super Admin' },
          companies: null,
        }}
        email="super@example.com"
        timeZone="UTC"
      />,
    )

    expect(screen.getByTestId('profile-overview-name')).toHaveTextContent('super@example.com')
    expect(screen.queryByTestId('profile-overview-email')).not.toBeInTheDocument()
    expect(screen.getByTestId('profile-role')).toHaveTextContent('Super Admin')
    expect(screen.getByTestId('profile-company')).toHaveTextContent('No company')
  })
})
