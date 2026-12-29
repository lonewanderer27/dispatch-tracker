import type { AppSupabaseClient } from '@/shared/supabase'

export interface UpdateUserInput {
  id: string
  displayName: string
  roleId: string
  companyId: string | null
}

/** Calls the admin_update_profile function. The database rejects anyone without profiles update permission. */
export async function updateUserProfile(
  client: AppSupabaseClient,
  input: UpdateUserInput,
): Promise<void> {
  const { error } = await client.rpc('admin_update_profile', {
    p_user_id: input.id,
    p_display_name: input.displayName,
    p_role_id: input.roleId,
    p_company_id: input.companyId ?? undefined,
  })
  if (error) throw new Error(error.message)
}
