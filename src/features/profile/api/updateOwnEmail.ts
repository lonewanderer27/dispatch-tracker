import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Requests an email change for the signed-in user via Supabase Auth confirmation links.
 * Returns the pending new_email recorded by Auth until confirmation completes.
 */
export async function updateOwnEmail(
  client: AppSupabaseClient,
  email: string,
  emailRedirectTo: string,
): Promise<{ pendingEmail: string | null }> {
  const trimmed = email.trim()
  const { data, error } = await client.auth.updateUser({ email: trimmed }, { emailRedirectTo })
  if (error) throw new Error(error.message)

  return { pendingEmail: data.user.new_email ?? trimmed }
}
