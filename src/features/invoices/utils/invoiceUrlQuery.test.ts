import { describe, expect, it } from 'vitest'
import { DEFAULT_INVOICE_QUERY } from '@/features/invoices/utils/invoiceQuery'
import { PAID_STATUS_ID, SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { parseInvoiceQuery, serializeInvoiceQuery } from '@/features/invoices/utils/invoiceUrlQuery'

const ISSUER = 'b0000000-0000-0000-0000-000000000001'
const BILL_TO = 'e1000000-0000-0000-0000-000000000001'

describe('invoiceUrlQuery', () => {
  it('reads an empty URL as the default query and writes the default as an empty URL', () => {
    expect(parseInvoiceQuery(new URLSearchParams())).toEqual(DEFAULT_INVOICE_QUERY)
    expect(serializeInvoiceQuery(DEFAULT_INVOICE_QUERY).toString()).toBe('')
  })

  it('round-trips search, statuses, voided, sort and page', () => {
    const query = {
      search: 'TT-2026',
      statusIds: [SENT_STATUS_ID, PAID_STATUS_ID],
      issuerIds: [ISSUER],
      billToIds: [BILL_TO],
      showVoid: true,
      sortBy: 'total' as const,
      sortDir: 'asc' as const,
      page: 3,
      pageSize: 25,
    }
    const params = serializeInvoiceQuery(query)
    expect(params.toString()).toBe(
      `q=TT-2026&status=${SENT_STATUS_ID}%2C${PAID_STATUS_ID}&issuer=${ISSUER}&billTo=${BILL_TO}&void=1&sort=total&dir=asc&page=3&size=25`,
    )
    expect(parseInvoiceQuery(params)).toEqual(query)
  })

  it('falls back to the default for bad values', () => {
    const query = parseInvoiceQuery(
      new URLSearchParams(
        'status=nope&issuer=nope&billTo=nope&void=yes&sort=owner&dir=up&page=0&size=7',
      ),
    )
    expect(query).toEqual(DEFAULT_INVOICE_QUERY)
  })
})
