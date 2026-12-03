import type { AppSupabaseClient } from '@/shared/supabase'
import type { ClientFeedback } from '@/types/db'

/** Calls get_client_feedbacks_for_cleaning_job_id. Newest first; empty array when none. */
export async function fetchClientFeedbacks(
  client: AppSupabaseClient,
  cleaningJobId: string,
): Promise<ClientFeedback[]> {
  const { data, error } = await client.rpc('get_client_feedbacks_for_cleaning_job_id', {
    p_cleaning_job_id: cleaningJobId,
  })
  if (error) throw new Error(error.message)
  return data
}
