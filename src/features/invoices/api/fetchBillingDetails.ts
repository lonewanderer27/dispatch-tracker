import type { AppSupabaseClient } from '@/shared/supabase'
import type { CompanyBillingDetails } from '@/types/db'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/** A company's billing details (address, invoice email, GST rate), or null when it has none. */
export async function fetchBillingDetails(
  client: AppSupabaseClient,
  companyId: string,
): Promise<CompanyBillingDetails | null> {
  const { data, error } = await client
    .from('company_billing_details')
    .select('*')
    .eq('company_id', companyId)
    .maybeSingle()
  throwIfError(error)
  return data
}
