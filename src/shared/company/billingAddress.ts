import type { CompanyBillingDetails } from '@/types/db'

/**
 * The billing address on one line, leaving out the parts that are not set, for example
 * "100 Sample Avenue NW, Suite 200, Edmonton, AB T5J 0A1, CA". The province and postal code sit
 * together. Null when no part is set, so the list shows "No address".
 */
export function billingAddressSummary(
  details: CompanyBillingDetails | null | undefined,
): string | null {
  if (!details) return null
  const region = [details.province_state, details.postal_code]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(' ')
  const parts = [
    details.address_line_1,
    details.address_line_2,
    details.city,
    region,
    details.country_code,
  ]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
  return parts.length > 0 ? parts.join(', ') : null
}
