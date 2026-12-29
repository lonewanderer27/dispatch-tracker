import type { Database } from './database.types'

type PublicSchema = Database['public']

export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row']
export type TablesInsert<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Update']

export type Company = Tables<'companies'>
export type CompanySubcontractor = Tables<'company_subcontractors'>
export type CompanyBillingDetails = Tables<'company_billing_details'>
// A company in the companies list, with its billing details embedded (one row per company).
export type CompanyListRow = Company & { company_billing_details?: CompanyBillingDetails | null }
// contact_search is a computed column (a search helper, see 0075), not a stored one: left out of the row type.
export type Client = Omit<Tables<'clients'>, 'contact_search'>
export type Contact = Tables<'contacts'>
export type ClientRow = Client & { companies: { name: string; color_motif: string } | null }
// A contact as the clients list shows it.
export type ClientListContact = Pick<
  Contact,
  'id' | 'first_name' | 'last_name' | 'contact_no' | 'messenger_link' | 'whatsapp'
>
// A client in the clients list: its preferred cleaners, each link with the cleaner embedded, and its contacts.
export type ClientListRow = ClientRow & {
  preferred_cleaners: { cleaner_id: string; cleaners: Cleaner | null }[]
  contacts: ClientListContact[]
}
export type Profile = Tables<'profiles'>
export type UserRow = Profile & {
  roles: { name: string } | null
  companies?: { name: string; color_motif: string } | null
}
export type Cleaner = Tables<'cleaners'>
// The generated type says daterange is unknown; the REST API returns its text form (e.g. "[2026-01-01,)").
export type CleanerHours = Omit<Tables<'cleaners_hours'>, 'effective_period'> & {
  effective_period: string
}
export type CleanerHoursSummary = Pick<CleanerHours, 'id' | 'hours' | 'effective_period'>
export type CompanyCleaner = Tables<'company_cleaners'>
export type PreferredCleaner = Tables<'preferred_cleaners'>
export type CleanerCompanyLink = CompanyCleaner & {
  companies: { name: string; color_motif: string } | null
}
export type CleaningType = Tables<'cleaning_types'>
export type CleaningJob = Tables<'cleaning_jobs'>
export type CleaningJobHourDuration = Tables<'cleaning_jobs_hour_durations'>
export type CleaningStatus = Tables<'cleaning_statuses'>
export type RecurringType = Tables<'recurring_types'>
// The generated type says daterange is unknown; the REST API returns its text form (e.g. "[2026-01-01,)").
export type RecurringCleaningJob = Omit<Tables<'recurring_cleaning_jobs'>, 'effective_period'> & {
  effective_period: string | null
}
export type Area = Tables<'areas'>
export type Item = Tables<'items'>
type PublicFunctions = PublicSchema['Functions']
export type JobCleaner = PublicFunctions['get_cleaners_for_cleaning_job_id']['Returns'][number]
// get_cleaners_hours returns jsonb for hours_by_status and null utilization when a cleaner has no active cleaners_hours row.
export type CleanerHoursUtilization = Omit<
  PublicFunctions['get_cleaners_hours']['Returns'][number],
  'hours_by_status' | 'utilization'
> & {
  hours_by_status: Record<string, number>
  utilization: number | null
}
// The generated type says feedback is always text; the column is optional, so it can be null.
export type ClientFeedback = Omit<
  PublicFunctions['get_client_feedbacks_for_cleaning_job_id']['Returns'][number],
  'feedback'
> & { feedback: string | null }
type ClientPropertyReturn = PublicFunctions['get_client_properties']['Returns'][number]
// A property of a client, with its one-line address. The generated type says every column is
// always set; these three are optional in the table, so they can be null.
export type ClientProperty = Omit<
  ClientPropertyReturn,
  'sqft' | 'address_line_2' | 'parking_instructions'
> & {
  sqft: number | null
  address_line_2: string | null
  parking_instructions: string | null
}
type CleaningJobListReturn = PublicFunctions['get_cleaning_jobs']['Returns'][number]
// The function returns the nested lists as jsonb; these are the shapes it builds.
export type CleaningJobListRow = Omit<
  CleaningJobListReturn,
  | 'cleaners'
  | 'cleaning_types'
  | 'feedbacks'
  | 'avg_rating'
  | 'contact_no'
  | 'whatsapp'
  | 'messenger_link'
  | 'recurring_type_id'
  | 'recurring_type_name'
  | 'recurring_type_color'
  | 'payment_status'
  | 'payment_percent'
  | 'payment_invoice_id'
  | 'payment_invoice_number'
  | 'payment_invoice_total'
  | 'payment_paid_amount'
  | 'cancellation_reason'
  | 'rescheduled_to_job_id'
> & {
  avg_rating: number | null
  // The job's contact (0065_get_cleaning_jobs_contact.sql). Null when the job has no contact, or
  // the value is missing or blank.
  contact_no: string | null
  whatsapp: string | null
  messenger_link: string | null
  recurring_type_id: string | null
  recurring_type_name: string | null
  recurring_type_color: string | null
  payment_status: 'no_invoice' | 'draft' | 'awaiting_payment' | 'partial' | 'paid'
  payment_percent: number | null
  payment_invoice_id: string | null
  payment_invoice_number: string | null
  payment_invoice_total: number | null
  payment_paid_amount: number | null
  cancellation_reason: string | null
  rescheduled_to_job_id: string | null
  cleaners: { cleaner_id: string; full_name: string }[]
  // Each cleaning type's name and color_motif (0029_color_motifs.sql), ordered by name.
  cleaning_types: { id: string; name: string; color: string }[]
  feedbacks: { rating: number; feedback: string | null; created_at: string }[]
}
export type CleanerWithCompanies = Cleaner & { company_cleaners: CleanerCompanyLink[] }
export type CleanerListRow = CleanerWithCompanies & {
  cleaners_hours: CleanerHoursSummary[]
}
