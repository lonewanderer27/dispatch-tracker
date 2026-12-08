import type { AppSupabaseClient } from '@/shared/supabase'

export interface UpdateClientFeedbackInput {
  id: string
  rating: number
  feedback: string | null
}

/**
 * Updates the rating and comment of one cleaning_feedbacks row. Row level security hides a row the
 * user may not change, so no row comes back and the call throws.
 */
export async function updateClientFeedback(
  client: AppSupabaseClient,
  { id, rating, feedback }: UpdateClientFeedbackInput,
): Promise<void> {
  const { error } = await client
    .from('cleaning_feedbacks')
    .update({ rating, feedback })
    .eq('id', id)
    .select('id')
    .single()
  if (error) throw new Error(error.message)
}
