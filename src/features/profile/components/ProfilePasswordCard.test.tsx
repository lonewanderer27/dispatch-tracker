import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProfilePasswordCard } from '@/features/profile/components/ProfilePasswordCard'

const mocks = vi.hoisted(() => ({
  updateOwnPassword: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/profile/api/updateOwnPassword', () => ({
  updateOwnPassword: (...args: unknown[]) => mocks.updateOwnPassword(...args) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  return {
    ...actual,
    message: {
      success: mocks.messageSuccess,
      error: mocks.messageError,
    },
  }
})

describe('ProfilePasswordCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.updateOwnPassword.mockResolvedValue(undefined)
  })

  it('validates minimum length, difference from current, and confirmation match', async () => {
    render(<ProfilePasswordCard />)

    expect(screen.getByRole('form', { name: 'Change password' })).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Current password'), 'same-password-1')
    await userEvent.type(screen.getByLabelText('New password'), 'short')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'different')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))

    expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument()
    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument()
    expect(mocks.updateOwnPassword).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText('New password'))
    await userEvent.type(screen.getByLabelText('New password'), 'same-password-1')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))

    expect(
      await screen.findByText('New password must be different from current password'),
    ).toBeInTheDocument()
    expect(mocks.updateOwnPassword).not.toHaveBeenCalled()
  })

  it('updates password, resets fields, and shows a success message', async () => {
    render(<ProfilePasswordCard />)

    await userEvent.type(screen.getByLabelText('Current password'), 'old-password-123')
    await userEvent.type(screen.getByLabelText('New password'), 'new-password-456')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'new-password-456')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))

    await waitFor(() => {
      expect(mocks.updateOwnPassword).toHaveBeenCalledWith(
        { tag: 'client' },
        { currentPassword: 'old-password-123', newPassword: 'new-password-456' },
      )
    })
    expect(mocks.messageSuccess).toHaveBeenCalledWith('Password updated')
    expect(screen.getByLabelText('Current password')).toHaveValue('')
    expect(screen.getByLabelText('New password')).toHaveValue('')
    expect(screen.getByLabelText('Confirm new password')).toHaveValue('')
  })

  it('shows the error message when password update fails', async () => {
    mocks.updateOwnPassword.mockRejectedValue(new Error('Current password is incorrect'))
    render(<ProfilePasswordCard />)

    await userEvent.type(screen.getByLabelText('Current password'), 'wrong-password-1')
    await userEvent.type(screen.getByLabelText('New password'), 'new-password-456')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'new-password-456')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))

    await waitFor(() => {
      expect(mocks.messageError).toHaveBeenCalledWith('Current password is incorrect')
    })
  })
})
