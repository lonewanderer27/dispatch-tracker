import type { AppSupabaseClient } from '@/shared/supabase'
import type { CompanyBillingInput } from '@/features/companies/utils/billingForm'
import type { ContactInput } from '@/features/companies/utils/contactForm'

export interface SaveCompanyInput {
  /** The company being edited, or null to add a new one. */
  companyId: string | null
  name: string
  colorMotif: string
  /** The full list of parent companies this one works for. Null leaves existing links alone. */
  worksForCompanyIds: string[] | null
  /** The company's own contact details (on companies). */
  contact: ContactInput
  /** The address and billing details (on company_billing_details). */
  billing: CompanyBillingInput
  /** The full list of subcontractors. Null leaves the subcontractors alone. */
  subcontractorIds: string[] | null
}

/**
 * Saves a company, its contact and billing details, its parent companies, and its subcontractors in
 * one call to save_company (0083), which runs as one transaction: if any part is refused, none of it
 * is saved. Returns the company id. Throws the database message when the save is refused.
 */
export async function saveCompany(
  client: AppSupabaseClient,
  input: SaveCompanyInput,
): Promise<string> {
  const { contact, billing } = input
  const { data, error } = await client.rpc('save_company', {
    p_company_id: input.companyId ?? undefined,
    p_name: input.name,
    p_color_motif: input.colorMotif,
    p_works_for_company_ids: input.worksForCompanyIds ?? undefined,
    p_email: contact.email ?? undefined,
    p_contact_no: contact.contact_no ?? undefined,
    p_messenger_link: contact.messenger_link ?? undefined,
    p_whatsapp: contact.whatsapp ?? undefined,
    p_invoice_email: billing.invoice_email ?? undefined,
    p_gst_percent: billing.gst_percent ?? undefined,
    p_address_line_1: billing.address_line_1 ?? undefined,
    p_address_line_2: billing.address_line_2 ?? undefined,
    p_city: billing.city ?? undefined,
    p_province_state: billing.province_state ?? undefined,
    p_postal_code: billing.postal_code ?? undefined,
    p_country_code: billing.country_code ?? undefined,
    p_subcontractor_ids: input.subcontractorIds ?? undefined,
    p_billing_name: billing.name ?? undefined,
  })
  if (error) throw new Error(error.message)
  return data
}
