import type { AppSupabaseClient } from '@/shared/supabase'

export interface CreateClientFeedbackInput {
  cleaningJobId: string
  rating: number
  feedback: string | null
}

/** Inserts one cleaning_feedbacks row. Throws the database message when the user may not. */
export async function createClientFeedback(
  client: AppSupabaseClient,
  { cleaningJobId, rating, feedback }: CreateClientFeedbackInput,
): Promise<void> {
  const { error } = await client
    .from('cleaning_feedbacks')
    .insert({ cleaning_job_id: cleaningJobId, rating, feedback })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
}
