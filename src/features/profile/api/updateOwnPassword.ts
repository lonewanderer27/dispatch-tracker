import type { AppSupabaseClient } from '@/shared/supabase'

export interface UpdateOwnPasswordInput {
  currentPassword: string
  newPassword: string
}

/**
 * Verifies the signed-in user's current password, then updates their Supabase Auth password.
 */
export async function updateOwnPassword(
  client: AppSupabaseClient,
  input: UpdateOwnPasswordInput,
): Promise<void> {
  const { data: userData, error: userError } = await client.auth.getUser()
  if (userError) throw new Error(userError.message)

  const email = userData.user.email
  if (!email) throw new Error('Unable to verify current user')

  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password: input.currentPassword,
  })
  if (signInError) {
    throw new Error(
      signInError.message === 'Invalid login credentials'
        ? 'Current password is incorrect'
        : signInError.message,
    )
  }

  const { error: updateError } = await client.auth.updateUser({ password: input.newPassword })
  if (updateError) throw new Error(updateError.message)
}
