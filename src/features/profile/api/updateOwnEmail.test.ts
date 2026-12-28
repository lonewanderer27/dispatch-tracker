import { describe, expect, it, vi } from 'vitest'
import { updateOwnEmail } from '@/features/profile/api/updateOwnEmail'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('updateOwnEmail', () => {
  it('calls supabase.auth.updateUser with trimmed email and emailRedirectTo', async () => {
    const updateUser = vi.fn().mockResolvedValue({
      data: { user: { email: 'old@example.com', new_email: 'new@example.com' } },
      error: null,
    })
    const client = { auth: { updateUser } } as unknown as AppSupabaseClient

    const result = await updateOwnEmail(
      client,
      '  new@example.com  ',
      'http://127.0.0.1:5173/profile',
    )

    expect(updateUser).toHaveBeenCalledWith(
      { email: 'new@example.com' },
      { emailRedirectTo: 'http://127.0.0.1:5173/profile' },
    )
    expect(result).toEqual({ pendingEmail: 'new@example.com' })
  })

  it('throws the auth error message when updateUser fails', async () => {
    const updateUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { message: 'A user with this email address has already been registered' },
    })
    const client = { auth: { updateUser } } as unknown as AppSupabaseClient

    await expect(
      updateOwnEmail(client, 'taken@example.com', 'http://127.0.0.1:5173/profile'),
    ).rejects.toThrow('A user with this email address has already been registered')
  })
})
