import { describe, expect, it, vi } from 'vitest'
import { updateOwnPassword } from '@/features/profile/api/updateOwnPassword'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('updateOwnPassword', () => {
  it('verifies current password then calls updateUser with newPassword', async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: { email: 'user@example.com' } },
      error: null,
    })
    const signInWithPassword = vi.fn().mockResolvedValue({ data: {}, error: null })
    const updateUser = vi.fn().mockResolvedValue({ data: {}, error: null })
    const client = {
      auth: { getUser, signInWithPassword, updateUser },
    } as unknown as AppSupabaseClient

    await updateOwnPassword(client, {
      currentPassword: 'old-password-123',
      newPassword: 'new-password-456',
    })

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'old-password-123',
    })
    expect(updateUser).toHaveBeenCalledWith({ password: 'new-password-456' })
  })

  it('rejects with a clear message when the current password is wrong', async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: { email: 'user@example.com' } },
      error: null,
    })
    const signInWithPassword = vi.fn().mockResolvedValue({
      data: {},
      error: { message: 'Invalid login credentials' },
    })
    const updateUser = vi.fn()
    const client = {
      auth: { getUser, signInWithPassword, updateUser },
    } as unknown as AppSupabaseClient

    await expect(
      updateOwnPassword(client, {
        currentPassword: 'wrong-password',
        newPassword: 'new-password-456',
      }),
    ).rejects.toThrow('Current password is incorrect')
    expect(updateUser).not.toHaveBeenCalled()
  })

  it('throws the updateUser error message when updating the password fails', async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: { email: 'user@example.com' } },
      error: null,
    })
    const signInWithPassword = vi.fn().mockResolvedValue({ data: {}, error: null })
    const updateUser = vi.fn().mockResolvedValue({
      data: {},
      error: { message: 'New password should be different from the old password.' },
    })
    const client = {
      auth: { getUser, signInWithPassword, updateUser },
    } as unknown as AppSupabaseClient

    await expect(
      updateOwnPassword(client, {
        currentPassword: 'old-password-123',
        newPassword: 'new-password-456',
      }),
    ).rejects.toThrow('New password should be different from the old password.')
  })

  it('throws when the current user cannot be loaded', async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { message: 'Auth session missing!' },
    })
    const client = {
      auth: { getUser, signInWithPassword: vi.fn(), updateUser: vi.fn() },
    } as unknown as AppSupabaseClient

    await expect(
      updateOwnPassword(client, {
        currentPassword: 'old-password-123',
        newPassword: 'new-password-456',
      }),
    ).rejects.toThrow('Auth session missing!')
  })
})
