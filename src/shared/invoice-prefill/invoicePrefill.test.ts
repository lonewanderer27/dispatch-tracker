import { describe, expect, it } from 'vitest'
import {
  buildCreateInvoiceUrlFromJobs,
  buildInvoiceJobLabels,
  buildInvoicePrefillParams,
  parseInvoicePrefill,
} from '@/shared/invoice-prefill/invoicePrefill'

const ISSUER = 'b0000000-0000-0000-0000-000000000001'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'
const JOB_1 = 'e3000000-0000-0000-0000-000000000001'
const JOB_2 = 'e3000000-0000-0000-0000-000000000002'
const DRAFT_1 = 'f1000000-0000-0000-0000-000000000001'

describe('buildInvoicePrefillParams', () => {
  it('writes single-line prefill and deduplicated job ids', () => {
    const params = buildInvoicePrefillParams({
      issuerId: ISSUER,
      clientId: CLIENT,
      description: '6 hr deep clean: oven',
      amount: 150,
      cleaningJobIds: [JOB_1, JOB_2, JOB_1],
      replaceDraftIds: [DRAFT_1],
    })
    expect(params.toString()).toBe(
      `issuer=${ISSUER}&client=${CLIENT}&description=6+hr+deep+clean%3A+oven&amount=150` +
        `&jobs=${encodeURIComponent(`${JOB_1},${JOB_2}`)}&replaceDrafts=${DRAFT_1}`,
    )
  })

  it('writes multi-line prefill as lines JSON when two or more lines are given', () => {
    const params = buildInvoicePrefillParams({
      issuerId: ISSUER,
      clientId: CLIENT,
      lines: [
        { description: 'Clean 1', amount: 120 },
        { description: 'Clean 2', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
    })
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      lines: [
        { description: 'Clean 1', amount: 120 },
        { description: 'Clean 2', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: undefined,
    })
  })

  it('leaves out empty and invalid values', () => {
    expect(
      buildInvoicePrefillParams({
        issuerId: 'nope',
        clientId: '',
        description: '   ',
        cleaningJobIds: ['nope'],
        replaceDraftIds: ['nope'],
      }).toString(),
    ).toBe('')
    expect(buildInvoicePrefillParams({ amount: -1 }).toString()).toBe('')
  })
})

describe('parseInvoicePrefill', () => {
  it('reads a prefill back', () => {
    const params = new URLSearchParams(
      `issuer=${ISSUER}&client=${CLIENT}&description=Deep+clean&amount=150.5&jobs=${JOB_1},${JOB_2}&replaceDrafts=${DRAFT_1}`,
    )
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: 'Deep clean',
      amount: 150.5,
      lines: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: [DRAFT_1],
    })
  })

  it('ignores bad values instead of failing', () => {
    const params = new URLSearchParams(
      'issuer=nope&client=&description=%20%20&amount=abc&lines=bad&jobs=nope&replaceDrafts=nope',
    )
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: undefined,
      billToKind: undefined,
      clientId: undefined,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      lines: undefined,
      cleaningJobIds: undefined,
      replaceDraftIds: undefined,
    })
  })

  it('accepts zero and a missing amount stays undefined', () => {
    expect(parseInvoicePrefill(new URLSearchParams('amount=0')).amount).toBe(0)
    expect(parseInvoicePrefill(new URLSearchParams()).amount).toBeUndefined()
  })

  it('trims a description and drops one that is only spaces', () => {
    expect(parseInvoicePrefill(new URLSearchParams('description=+Deep+clean+')).description).toBe(
      'Deep clean',
    )
    expect(parseInvoicePrefill(new URLSearchParams('description=+++')).description).toBeUndefined()
  })
})

describe('buildCreateInvoiceUrlFromJobs & buildInvoiceJobLabels', () => {
  it('builds a multi-line URL and labels for multiple jobs', () => {
    const url = buildCreateInvoiceUrlFromJobs([
      {
        id: JOB_1,
        company_id: ISSUER,
        client_id: CLIENT,
        description: 'Job 1',
        rate: 120,
        cleaning_types: [],
      },
      {
        id: JOB_2,
        company_id: ISSUER,
        client_id: CLIENT,
        description: '',
        rate: 180,
        cleaning_types: [{ name: 'Deep' }],
      },
    ])
    const params = new URLSearchParams(url.split('?')[1])
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      lines: [
        { description: 'Job 1', amount: 120 },
        { description: 'Deep', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: undefined,
    })

    const subCompany = 'b0000000-0000-0000-0000-000000000002'
    const otherClient = 'e1000000-0000-0000-0000-000000000005'
    const subUrl = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: subCompany,
          client_id: CLIENT,
          description: 'Job 1',
          rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: subCompany,
          client_id: otherClient,
          description: 'Job 2',
          rate: 180,
          cleaning_types: [],
        },
      ],
      { worksForCompanyId: ISSUER },
    )
    expect(parseInvoicePrefill(new URLSearchParams(subUrl.split('?')[1]))).toMatchObject({
      issuerId: ISSUER,
      billToKind: 'company',
      billToCompanyId: subCompany,
      clientId: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
    })

    const multiClientUrl = buildCreateInvoiceUrlFromJobs([
      {
        id: JOB_1,
        company_id: ISSUER,
        client_id: CLIENT,
        description: 'Job 1',
        rate: 120,
        cleaning_types: [],
      },
      {
        id: JOB_2,
        company_id: ISSUER,
        client_id: otherClient,
        description: 'Job 2',
        rate: 180,
        cleaning_types: [],
      },
    ])
    expect(parseInvoicePrefill(new URLSearchParams(multiClientUrl.split('?')[1]))).toMatchObject({
      issuerId: ISSUER,
      billToKind: 'company',
      billToCompanyId: undefined,
      clientId: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
    })

    expect(
      buildCreateInvoiceUrlFromJobs([
        {
          id: JOB_1,
          company_id: ISSUER,
          client_id: CLIENT,
          description: 'Job 1',
          rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: subCompany,
          client_id: otherClient,
          description: 'Job 2',
          rate: 180,
          cleaning_types: [],
        },
      ]),
    ).toBe('/invoices/create')

    const labels = buildInvoiceJobLabels(
      [{ id: JOB_1, schedule: '2026-12-01T09:00:00+00:00', rate: 120 }],
      'UTC',
    )
    expect(labels[JOB_1]).toContain('$120.00')

    const labelsWithClient = buildInvoiceJobLabels(
      [{ id: JOB_1, schedule: '2026-12-01T09:00:00+00:00', rate: 120, client_name: 'Xavier' }],
      'UTC',
    )
    expect(labelsWithClient[JOB_1]).toContain('Xavier')
    expect(labelsWithClient[JOB_1]).toContain('$120.00')
  })
})
