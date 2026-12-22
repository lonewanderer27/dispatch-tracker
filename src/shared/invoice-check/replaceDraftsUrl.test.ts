import { describe, expect, it } from 'vitest'
import { appendReplaceDraftsParams } from '@/shared/invoice-check/replaceDraftsUrl'

const DRAFT_1 = 'f1000000-0000-0000-0000-000000000001'
const DRAFT_2 = 'f1000000-0000-0000-0000-000000000002'

describe('appendReplaceDraftsParams', () => {
  it('returns the original url when there are no valid draft UUIDs', () => {
    expect(
      appendReplaceDraftsParams('/invoices/create?jobs=j1', [
        { id: 'not-a-uuid', invoice_number: 'TT-1' },
      ]),
    ).toBe('/invoices/create?jobs=j1')
  })

  it('appends deduplicated replaceDrafts and replaceDraftNumbers query params', () => {
    expect(
      appendReplaceDraftsParams('/invoices/create?jobs=j1', [
        { id: DRAFT_1, invoice_number: 'TT-20261201-01' },
        { id: DRAFT_1, invoice_number: 'TT-20261201-01' },
        { id: DRAFT_2, invoice_number: '  TT-20261202-01  ' },
      ]),
    ).toBe(
      `/invoices/create?jobs=j1&replaceDrafts=${DRAFT_1}%2C${DRAFT_2}&replaceDraftNumbers=TT-20261201-01%2CTT-20261202-01`,
    )
  })
})
