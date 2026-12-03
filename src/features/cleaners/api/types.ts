export interface NewCleanerInput {
  first_name: string
  last_name: string
  middle_name?: string | null
  company_ids: string[]
}

export interface CleanerUpdateInput extends NewCleanerInput {
  id: string
}
