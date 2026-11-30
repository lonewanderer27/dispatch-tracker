// Data access for the Cleaners screen. Takes the client as an argument so tests can pass a mock.
import type { AppSupabaseClient } from '@/shared/supabase'

export interface NewCleanerInput {
  first_name: string
  last_name: string
  middle_name?: string | null
  company_ids: string[]
}

/**
 * Calls create_and_assign_cleaners: saves the cleaner and links the companies in one database
 * transaction, so either all of it is saved or none. Returns the new cleaner's id. The database
 * rejects anyone who is not allowed to create cleaners or company links.
 */
export async function createCleanerWithCompanies(
  client: AppSupabaseClient,
  input: NewCleanerInput,
): Promise<string> {
  const { data, error } = await client.rpc('create_and_assign_cleaners', {
    p_first_name: input.first_name,
    p_last_name: input.last_name,
    // An omitted middle name becomes null in the database.
    p_middle_name: input.middle_name ?? undefined,
    p_company_ids: input.company_ids,
  })
  if (error) throw new Error(error.message)
  return data
}

export interface CleanerUpdateInput extends NewCleanerInput {
  id: string
}

/**
 * Calls update_cleaner_and_companies: changes the cleaner's names and makes their company links
 * match company_ids, in one database transaction. The database rejects anyone who is not allowed
 * to change the cleaner, and then nothing is changed.
 */
export async function updateCleanerWithCompanies(
  client: AppSupabaseClient,
  input: CleanerUpdateInput,
): Promise<void> {
  const { error } = await client.rpc('update_cleaner_and_companies', {
    p_cleaner_id: input.id,
    p_first_name: input.first_name,
    p_last_name: input.last_name,
    // An omitted middle name becomes null in the database.
    p_middle_name: input.middle_name ?? undefined,
    p_company_ids: input.company_ids,
  })
  if (error) throw new Error(error.message)
}
