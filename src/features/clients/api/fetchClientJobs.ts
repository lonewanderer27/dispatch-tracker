import type { AppSupabaseClient } from '@/shared/supabase'
import type { Cleaner } from '@/types/db'

const CLIENT_JOBS_SELECT =
  'id, schedule, total_rate, hours, description, property_id, ' +
  'cleaning_statuses(name, color_motif), ' +
  'cleaning_job_cleaning_types(cleaning_types(name, color_motif)), ' +
  'cleaning_job_assignments(cleaners(id, first_name, middle_name, last_name))'

export interface ClientJobRow {
  id: string
  schedule: string
  total_rate: number
  hours: number
  description: string | null
  property_id: string
  cleaning_statuses: { name: string; color_motif: string } | null
  cleaning_job_cleaning_types: {
    cleaning_types: { name: string; color_motif: string } | null
  }[]
  cleaning_job_assignments: {
    cleaners: Cleaner | null
  }[]
}

/** Fetches every cleaning job of one client, newest first. */
export async function fetchClientJobs(
  client: AppSupabaseClient,
  clientId: string,
): Promise<ClientJobRow[]> {
  const { data, error } = await client
    .from('cleaning_jobs')
    .select(CLIENT_JOBS_SELECT)
    .eq('client_id', clientId)
    .order('schedule', { ascending: false })
  if (error) throw new Error(error.message)
  return data as unknown as ClientJobRow[]
}
