import type { AppSupabaseClient } from '@/shared/supabase'

export interface AuthUserEmail {
  email: string | null
  pendingEmail: string | null
}

/** Reads the signed-in user's current email and any pending new_email from Supabase Auth. */
export async function fetchAuthUserEmail(client: AppSupabaseClient): Promise<AuthUserEmail> {
  const { data, error } = await client.auth.getUser()
  if (error) throw new Error(error.message)

  return {
    email: data.user.email ?? null,
    pendingEmail: data.user.new_email ?? null,
  }
}
