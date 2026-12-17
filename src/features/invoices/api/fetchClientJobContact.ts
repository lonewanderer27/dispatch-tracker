import type { AddressParts } from '@/shared/company/billingAddress'
import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/** What a client's invoice shows as the billed address and contact number. */
export interface ClientJobContact {
  /** The contact's number on the job; null when the job has no contact. */
  contactNo: string | null
  /** The job's property address; null when there is no job. */
  address: AddressParts | null
}

/**
 * The contact number and property address of a client's most recent cleaning job (latest schedule),
 * which render-invoice prints as the bill-to contact and address. Both are null when the client has
 * no job.
 */
export async function fetchClientJobContact(
  client: AppSupabaseClient,
  clientId: string,
): Promise<ClientJobContact> {
  const { data, error } = await client
    .from('cleaning_jobs')
    .select(
      'contacts(contact_no), properties(address_line_1, address_line_2, city, province_state, postal_code, country_code)',
    )
    .eq('client_id', clientId)
    .order('schedule', { ascending: false })
    .limit(1)
    .maybeSingle()
  throwIfError(error)
  return { contactNo: data?.contacts?.contact_no ?? null, address: data?.properties ?? null }
}
