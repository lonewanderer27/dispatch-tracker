export interface CapacityHoursInput {
  hours?: number | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
}

export interface NewCleanerInput extends CapacityHoursInput {
  first_name: string
  last_name: string
  middle_name?: string | null
  company_ids: string[]
}

export interface CleanerUpdateInput extends NewCleanerInput {
  id: string
}

export interface LinkCleanerCompaniesInput extends CapacityHoursInput {
  cleanerId: string
  companyIds: string[]
}
