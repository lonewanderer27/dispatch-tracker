import { describe, expect, it, vi } from 'vitest'
import { fetchAuthUserEmail } from '@/features/profile/api/fetchAuthUserEmail'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchAuthUserEmail', () => {
  it('returns the current and pending email from supabase.auth.getUser', async () => {
    const client = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { email: 'old@example.com', new_email: 'new@example.com' } },
          error: null,
        }),
      },
    }

    expect(await fetchAuthUserEmail(client as unknown as AppSupabaseClient)).toEqual({
      email: 'old@example.com',
      pendingEmail: 'new@example.com',
    })
  })

  it('returns null fields when user or new_email is absent', async () => {
    const client = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { email: 'user@example.com' } },
          error: null,
        }),
      },
    }

    expect(await fetchAuthUserEmail(client as unknown as AppSupabaseClient)).toEqual({
      email: 'user@example.com',
      pendingEmail: null,
    })
  })

  it('throws the auth error message when getUser fails', async () => {
    const client = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: null },
          error: { message: 'Auth session missing!' },
        }),
      },
    }

    await expect(fetchAuthUserEmail(client as unknown as AppSupabaseClient)).rejects.toThrow(
      'Auth session missing!',
    )
  })
})
