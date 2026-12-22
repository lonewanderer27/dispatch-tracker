/** Fixed UUID of the Done cleaning status (supabase/seeds/04_cleaning_statuses.sql). */
export const DONE_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000004'

export interface RecurringTypeInfo {
  id: string
  code: string
  name: string
  color_motif: string
}

export interface RecurringJobCheckRecord {
  id: string
  cleaning_job_id: string
  recurring_type_id: string
  effective_period: string | null
  next_cleaning_job_id: string | null
  recurring_types: RecurringTypeInfo
  cleaning_jobs: {
    id: string
    schedule: string
    clients: { name: string } | null
  }
}
