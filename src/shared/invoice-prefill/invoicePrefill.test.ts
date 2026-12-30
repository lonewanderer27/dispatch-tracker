import { describe, expect, it } from 'vitest'
import {
  buildCreateInvoiceUrlForClient,
  buildCreateInvoiceUrlFromJobs,
  buildInvoiceJobLabels,
  buildInvoicePrefillParams,
  parseInvoicePrefill,
} from '@/shared/invoice-prefill/invoicePrefill'

const ISSUER = 'b0000000-0000-0000-0000-000000000001'
const MAIDS = 'b0000000-0000-0000-0000-000000000003'
const DIAMOND = 'b0000000-0000-0000-0000-000000000004'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'
const OTHER_CLIENT = 'e1000000-0000-0000-0000-000000000005'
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
      hours: 6,
      cleaningJobIds: [JOB_1, JOB_2, JOB_1],
      replaceDraftIds: [DRAFT_1],
    })
    expect(params.toString()).toBe(
      `issuer=${ISSUER}&client=${CLIENT}&description=6+hr+deep+clean%3A+oven&amount=150&hours=6` +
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
      serviceDate: undefined,
      customerName: undefined,
      serviceAddress: undefined,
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

  it('preserves hours, serviceDate, customerName and serviceAddress for single and multi-line prefills', () => {
    const single = buildInvoicePrefillParams({
      issuerId: ISSUER,
      description: 'Deep clean',
      amount: 150,
      hours: 4.5,
      serviceDate: '2026-11-09',
      customerName: 'Wren Whitcombe',
      serviceAddress: '42 Oak Ave, Edmonton, AB',
    })
    expect(parseInvoicePrefill(single)).toMatchObject({
      description: 'Deep clean',
      amount: 150,
      hours: 4.5,
      serviceDate: '2026-11-09',
      customerName: 'Wren Whitcombe',
      serviceAddress: '42 Oak Ave, Edmonton, AB',
    })

    const multi = buildInvoicePrefillParams({
      issuerId: ISSUER,
      lines: [
        {
          description: 'Clean 1',
          amount: 120,
          hours: 3,
          serviceDate: '2026-11-09',
          customerName: 'Wren Whitcombe',
          serviceAddress: '42 Oak Ave',
        },
        { description: 'Clean 2', amount: 180 },
      ],
    })
    expect(parseInvoicePrefill(multi).lines).toEqual([
      {
        description: 'Clean 1',
        amount: 120,
        hours: 3,
        serviceDate: '2026-11-09',
        customerName: 'Wren Whitcombe',
        serviceAddress: '42 Oak Ave',
      },
      { description: 'Clean 2', amount: 180 },
    ])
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
      serviceDate: undefined,
      customerName: undefined,
      serviceAddress: undefined,
      lines: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: [DRAFT_1],
    })
  })

  it('ignores bad values instead of failing', () => {
    const params = new URLSearchParams(
      'issuer=nope&client=&description=%20%20&amount=abc&serviceDate=bad-date&lines=bad&jobs=nope&replaceDrafts=nope',
    )
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: undefined,
      billToKind: undefined,
      clientId: undefined,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      serviceDate: undefined,
      customerName: undefined,
      serviceAddress: undefined,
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

describe('buildCreateInvoiceUrlFromJobs & buildCreateInvoiceUrlForClient & buildInvoiceJobLabels', () => {
  it('prefills client when jobs belong to the user company and share one client', () => {
    const url = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: ISSUER,
          client_id: CLIENT,
          description: 'Job 1',
          total_rate: 120,
          hours: 3,
          effective_hours: 4.5,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: ISSUER,
          client_id: CLIENT,
          description: '',
          total_rate: 180,
          hours: 6,
          cleaning_types: [{ name: 'Deep' }],
        },
      ],
      { userCompanyId: ISSUER, worksForCompanyIds: [MAIDS, DIAMOND] },
    )
    const params = new URLSearchParams(url.split('?')[1])
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      serviceDate: undefined,
      customerName: undefined,
      serviceAddress: undefined,
      lines: [
        { description: 'Job 1', amount: 120, hours: 4.5 },
        { description: 'Deep', amount: 180, hours: 6 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: undefined,
    })
  })

  it('prefills issuer from userCompanyId and bills the parent company for single or multi-client subcontractor jobs', () => {
    const multiParentJobsUrl = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: MAIDS,
          client_id: CLIENT,
          description: 'Job 1',
          total_rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: MAIDS,
          client_id: OTHER_CLIENT,
          description: 'Job 2',
          total_rate: 180,
          cleaning_types: [],
        },
      ],
      { userCompanyId: ISSUER, worksForCompanyIds: [MAIDS, DIAMOND] },
    )
    expect(
      parseInvoicePrefill(new URLSearchParams(multiParentJobsUrl.split('?')[1])),
    ).toMatchObject({
      issuerId: ISSUER,
      billToKind: 'company',
      billToCompanyId: MAIDS,
      clientId: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
    })

    const singleParentJobUrl = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: DIAMOND,
          client_id: CLIENT,
          description: 'Job 1',
          total_rate: 140,
          cleaning_types: [],
        },
      ],
      { userCompanyId: ISSUER, worksForCompanyIds: [MAIDS, DIAMOND] },
    )
    expect(
      parseInvoicePrefill(new URLSearchParams(singleParentJobUrl.split('?')[1])),
    ).toMatchObject({
      issuerId: ISSUER,
      billToKind: 'company',
      billToCompanyId: DIAMOND,
      clientId: undefined,
      cleaningJobIds: [JOB_1],
    })
  })

  it('leaves billToCompany unset when multiple clients of the user company are selected', () => {
    const multiClientUrl = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: ISSUER,
          client_id: CLIENT,
          description: 'Job 1',
          total_rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: ISSUER,
          client_id: OTHER_CLIENT,
          description: 'Job 2',
          total_rate: 180,
          cleaning_types: [],
        },
      ],
      { userCompanyId: ISSUER, worksForCompanyIds: [MAIDS, DIAMOND] },
    )
    expect(parseInvoicePrefill(new URLSearchParams(multiClientUrl.split('?')[1]))).toMatchObject({
      issuerId: ISSUER,
      billToKind: 'company',
      billToCompanyId: undefined,
      clientId: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
    })
  })

  it('keeps issuer when jobs span multiple companies', () => {
    expect(
      buildCreateInvoiceUrlFromJobs([
        {
          id: JOB_1,
          company_id: ISSUER,
          client_id: CLIENT,
          description: 'Job 1',
          total_rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: MAIDS,
          client_id: OTHER_CLIENT,
          description: 'Job 2',
          total_rate: 180,
          cleaning_types: [],
        },
      ]),
    ).toBe('/invoices/create')

    expect(
      buildCreateInvoiceUrlFromJobs(
        [
          {
            id: JOB_1,
            company_id: ISSUER,
            client_id: CLIENT,
            description: 'Job 1',
            total_rate: 120,
            cleaning_types: [],
          },
          {
            id: JOB_2,
            company_id: MAIDS,
            client_id: OTHER_CLIENT,
            description: 'Job 2',
            total_rate: 180,
            cleaning_types: [],
          },
        ],
        { userCompanyId: ISSUER, worksForCompanyIds: [MAIDS] },
      ),
    ).toBe(`/invoices/create?issuer=${ISSUER}`)
  })

  it('builds a blank client invoice URL respecting parent relationships', () => {
    expect(
      buildCreateInvoiceUrlForClient(CLIENT, ISSUER, {
        userCompanyId: ISSUER,
        worksForCompanyIds: [MAIDS],
      }),
    ).toBe(`/invoices/create?issuer=${ISSUER}&client=${CLIENT}`)

    expect(
      buildCreateInvoiceUrlForClient(CLIENT, MAIDS, {
        userCompanyId: ISSUER,
        worksForCompanyIds: [MAIDS],
      }),
    ).toBe(`/invoices/create?issuer=${ISSUER}&billTo=company&billToCompany=${MAIDS}`)
  })

  it('falls back to cleaning types when job description is null', () => {
    const url = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: ISSUER,
          client_id: CLIENT,
          description: null,
          total_rate: 180,
          cleaning_types: [{ name: 'Move-out' }],
        },
      ],
      { userCompanyId: ISSUER },
    )
    const params = new URLSearchParams(url.split('?')[1])
    expect(parseInvoicePrefill(params)).toMatchObject({
      description: 'Move-out',
      amount: 180,
      cleaningJobIds: [JOB_1],
    })
  })

  it('builds readable job labels', () => {
    const labels = buildInvoiceJobLabels(
      [{ id: JOB_1, schedule: '2026-12-01T09:00:00+00:00', total_rate: 120 }],
      'UTC',
    )
    expect(labels[JOB_1]).toMatch(/\$120\.00/)
  })
})
