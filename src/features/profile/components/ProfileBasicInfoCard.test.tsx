import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProfileBasicInfoCard } from '@/features/profile/components/ProfileBasicInfoCard'
import type { UserRow } from '@/types/db'

const ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000001'
const SUPER_ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000003'

const mocks = vi.hoisted(() => ({
  onSave: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
  messageInfo: vi.fn(),
}))

vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({
    selectProps: {
      options: [
        { label: 'Maids in Pink', value: 'co2' },
        { label: 'The Tidy Team', value: 'co1' },
      ],
    },
  }),
}))

vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  return {
    ...actual,
    message: {
      success: mocks.messageSuccess,
      error: mocks.messageError,
      info: mocks.messageInfo,
    },
  }
})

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

function dropdown() {
  const el = document.querySelector<HTMLElement>(
    '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
  )
  if (!el) throw new Error('dropdown not open')
  return el
}

describe('ProfileBasicInfoCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.onSave.mockResolvedValue({ profileSaved: true, emailRequested: false })
  })

  it('shows a loading skeleton until the profile is loaded', () => {
    render(
      <ProfileBasicInfoCard
        isLoaded={false}
        profile={undefined}
        email=""
        pendingEmail={null}
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )
    expect(screen.getByTestId('profile-basic-loading')).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })

  it('prefills Email and Nickname and shows the admin-managed notice for non-Super Admins', () => {
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        pendingEmail={null}
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    expect(screen.getByRole('form', { name: 'Basic information' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveValue('admin@example.com')
    expect(screen.getByLabelText('Nickname')).toHaveValue('Local Admin')
    expect(screen.queryByRole('combobox', { name: 'Company' })).not.toBeInTheDocument()
    expect(
      screen.getByText('Your role and company are managed by a Super Admin on the Users page.'),
    ).toBeInTheDocument()
  })

  it('shows pending email confirmation notice when pendingEmail is set', () => {
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        pendingEmail="pending@example.com"
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    expect(
      screen.getByText(
        'Pending confirmation for pending@example.com. Check your email to confirm.',
      ),
    ).toBeInTheDocument()
  })

  it('saves an updated nickname and shows a success message', async () => {
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        pendingEmail={null}
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    const nickname = screen.getByLabelText('Nickname')
    await userEvent.clear(nickname)
    await userEvent.type(nickname, 'Ops Lead')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mocks.onSave).toHaveBeenCalledWith({
        email: 'admin@example.com',
        displayName: 'Ops Lead',
        companyId: 'co1',
      })
    })
    expect(mocks.messageSuccess).toHaveBeenCalledWith('Profile saved')
  })

  it('shows the confirmation email message when an email change is requested', async () => {
    mocks.onSave.mockResolvedValue({ profileSaved: false, emailRequested: true })
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        pendingEmail={null}
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    const emailInput = screen.getByLabelText('Email')
    await userEvent.clear(emailInput)
    await userEvent.type(emailInput, 'new@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mocks.onSave).toHaveBeenCalledWith({
        email: 'new@example.com',
        displayName: 'Local Admin',
        companyId: 'co1',
      })
    })
    expect(mocks.messageSuccess).toHaveBeenCalledWith(
      'Confirmation email sent. Check your email to confirm the new address.',
    )
  })

  it('lets a Super Admin change or clear their own Company', async () => {
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={{
          ...baseProfile,
          role_id: SUPER_ADMIN_ROLE_ID,
          roles: { name: 'Super Admin' },
        }}
        email="super@example.com"
        pendingEmail={null}
        canEditCompany
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(within(dropdown()).getByText('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mocks.onSave).toHaveBeenCalledWith({
        email: 'super@example.com',
        displayName: 'Local Admin',
        companyId: 'co2',
      })
    })

    const clear = document.querySelector('.ant-select-clear')
    if (!clear) throw new Error('clear button not found')
    fireEvent.mouseDown(clear)
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mocks.onSave).toHaveBeenCalledWith({
        email: 'super@example.com',
        displayName: 'Local Admin',
        companyId: null,
      })
    })
  })

  it('rejects invalid email and surfaces save errors', async () => {
    mocks.onSave.mockRejectedValue(new Error('Update rejected'))
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        pendingEmail={null}
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    const emailInput = screen.getByLabelText('Email')
    await userEvent.clear(emailInput)
    await userEvent.type(emailInput, 'not-an-email')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(mocks.onSave).not.toHaveBeenCalled()

    await userEvent.clear(emailInput)
    await userEvent.type(emailInput, 'valid@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mocks.messageError).toHaveBeenCalledWith('Update rejected')
    })
  })
})
