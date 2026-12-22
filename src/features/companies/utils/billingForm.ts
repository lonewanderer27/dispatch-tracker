/** The text columns of company_billing_details that the company form shows. */
export const BILLING_TEXT_FIELDS = [
  'name',
  'invoice_email',
  'address_line_1',
  'address_line_2',
  'city',
  'province_state',
  'postal_code',
  'country_code',
] as const

export type BillingTextField = (typeof BILLING_TEXT_FIELDS)[number]

/** The billing form values as antd gives them: text, or the GST rate as a number. */
export type BillingFormValues = Partial<Record<BillingTextField, string | null>> & {
  gst_percent?: number | string | null
}

/** The billing columns, as save_company takes them. A null clears the column. */
export type CompanyBillingInput = Record<BillingTextField, string | null> & {
  gst_percent: number | null
}

/**
 * Turns the billing form into the billing columns. Text is trimmed and a blank field becomes null;
 * the GST rate becomes a number, or null when cleared. A field missing from the form is null too.
 */
export function toBillingInput(values: BillingFormValues | undefined): CompanyBillingInput {
  const input = { gst_percent: null } as Partial<CompanyBillingInput>
  for (const field of BILLING_TEXT_FIELDS) {
    const text = values?.[field]?.trim() ?? ''
    input[field] = text === '' ? null : text
  }
  const gst = values?.gst_percent
  input.gst_percent = gst === null || gst === undefined || gst === '' ? null : Number(gst)
  return input as CompanyBillingInput
}
