import type { AppSupabaseClient } from '@/shared/supabase'

export interface UpdateOwnDisplayNameInput {
  id: string
  displayName: string
}

/** Updates profiles.display_name for the signed-in user (allowed by profiles_update_own). */
export async function updateOwnDisplayName(
  client: AppSupabaseClient,
  input: UpdateOwnDisplayNameInput,
): Promise<void> {
  const { error } = await client
    .from('profiles')
    .update({ display_name: input.displayName.trim() })
    .eq('id', input.id)
  if (error) throw new Error(error.message)
}
