import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_INVOICE_NOTES,
  DEFAULT_INVOICE_TERMS,
  newInvoiceValues,
  toDraft,
  toSaveInput,
  type InvoiceFormValues,
} from '@/features/invoices/utils/invoiceForm'

const filled: InvoiceFormValues = {
  issued_by_company_id: 'co1',
  bill_to_kind: 'client',
  client_id: 'c1',
  bill_to_company_id: 'co2',
  variant: 'modern',
  show_qty: true,
  show_hours: false,
  invoice_date: dayjs('2026-12-09'),
  due_date: dayjs('2026-12-23'),
  notes: '  Thanks!  ',
  terms_and_conditions: '  Net 14  ',
  tip: 15,
  lines: [
    { description: ' Deep clean ', quantity: 2, hours: 5, unit_price: 100 },
    { description: '', quantity: 1, hours: null, unit_price: 5 },
  ],
}

describe('newInvoiceValues', () => {
  it('bills a client, is dated today and has one empty line', () => {
    const values = newInvoiceValues()
    expect(values.bill_to_kind).toBe('client')
    expect(values.show_qty).toBe(true)
    expect(values.show_hours).toBe(false)
    expect(values.invoice_date?.isSame(dayjs(), 'day')).toBe(true)
    expect(values.tip).toBeNull()
    expect(values.lines).toEqual([
      {
        description: '',
        service_date: null,
        customer_name: '',
        service_address: '',
        quantity: 1,
        hours: null,
        unit_price: null,
      },
    ])
  })

  it('starts the notes with the closing line and the business and licence numbers', () => {
    expect(DEFAULT_INVOICE_NOTES).toBe(
      'It was great doing business with you!\n\n' +
        'Business No.: 750172363\n' +
        'License No.: 750172363-RT0001',
    )
    expect(newInvoiceValues().notes).toBe(DEFAULT_INVOICE_NOTES)
  })

  it('starts the terms and conditions with the payment sentence', () => {
    expect(DEFAULT_INVOICE_TERMS).toBe('Please make the payment by the due date.')
    expect(newInvoiceValues().terms_and_conditions).toBe(DEFAULT_INVOICE_TERMS)
  })
})

describe('toDraft', () => {
  it('builds the draft from the complete lines, billing only the chosen kind', () => {
    expect(toDraft(filled)).toEqual({
      issued_by_company_id: 'co1',
      client_id: 'c1',
      bill_to_company_id: null,
      variant: 'modern',
      invoice_date: '2026-12-09',
      due_date: '2026-12-23',
      notes: 'Thanks!',
      terms_and_conditions: 'Net 14',
      tip: 15,
      show_qty: true,
      show_hours: false,
      lines: [
        {
          description: 'Deep clean',
          service_date: null,
          customer_name: null,
          service_address: null,
          quantity: 2,
          hours: null,
          unit_price: 100,
        },
      ],
    })
  })

  it('accepts a line with customer, date, or address and hours even when description is blank', () => {
    expect(
      toDraft({
        ...filled,
        show_qty: false,
        show_hours: true,
        tip: null,
        lines: [
          {
            description: '',
            service_date: dayjs('2026-11-09'),
            customer_name: ' Wren Whitcombe ',
            service_address: ' 42 Oak Ave ',
            quantity: 1,
            hours: 4,
            unit_price: 30,
          },
        ],
      }),
    ).toMatchObject({
      tip: 0,
      show_qty: false,
      show_hours: true,
      lines: [
        {
          description: null,
          service_date: '2026-11-09',
          customer_name: 'Wren Whitcombe',
          service_address: '42 Oak Ave',
          quantity: null,
          hours: 4,
          unit_price: 30,
        },
      ],
    })
  })

  it('forwards both quantity and hours when both columns are enabled', () => {
    expect(
      toDraft({
        ...filled,
        show_qty: true,
        show_hours: true,
      }),
    ).toMatchObject({
      show_qty: true,
      show_hours: true,
      lines: [
        {
          description: 'Deep clean',
          quantity: 2,
          hours: 5,
          unit_price: 100,
        },
      ],
    })
  })

  it('carries the number of an invoice being edited', () => {
    expect(toDraft(filled, 'TT-20261209-01')).toMatchObject({ invoice_number: 'TT-20261209-01' })
    expect(toDraft(filled)).not.toHaveProperty('invoice_number')
  })

  it('bills the company when the kind is company', () => {
    expect(toDraft({ ...filled, bill_to_kind: 'company' })).toMatchObject({
      client_id: null,
      bill_to_company_id: 'co2',
    })
  })

  it('is null until the form can be previewed', () => {
    expect(toDraft(undefined)).toBeNull()
    expect(toDraft({ ...filled, issued_by_company_id: undefined })).toBeNull()
    expect(toDraft({ ...filled, client_id: undefined })).toBeNull()
    expect(toDraft({ ...filled, variant: undefined })).toBeNull()
    expect(toDraft({ ...filled, tip: -1 })).toBeNull()
    expect(toDraft({ ...filled, show_qty: false, show_hours: false })).toBeNull()
    expect(
      toDraft({
        ...filled,
        show_qty: false,
        show_hours: true,
        lines: [{ description: 'x', quantity: 1, hours: 0, unit_price: 1 }],
      }),
    ).toBeNull()
    expect(
      toDraft({ ...filled, lines: [{ description: 'x', quantity: 0, unit_price: 1 }] }),
    ).toBeNull()
    expect(
      toDraft({ ...filled, lines: [{ description: 'x', quantity: 1, unit_price: null }] }),
    ).toBeNull()
  })
})

describe('toSaveInput', () => {
  it('sends every line, the dates as YYYY-MM-DD and the target invoice', () => {
    expect(
      toSaveInput(filled, {
        invoiceId: 'i1',
        expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
        templateId: 't2',
      }),
    ).toEqual({
      invoiceId: 'i1',
      expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
      issuedByCompanyId: 'co1',
      clientId: 'c1',
      billToCompanyId: null,
      templateId: 't2',
      invoiceDate: '2026-12-09',
      dueDate: '2026-12-23',
      notes: 'Thanks!',
      termsAndConditions: 'Net 14',
      tip: 15,
      showQty: true,
      showHours: false,
      cleaningJobIds: [],
      replaceDraftIds: null,
      lines: [
        {
          description: 'Deep clean',
          service_date: null,
          customer_name: null,
          service_address: null,
          quantity: 2,
          hours: null,
          unit_price: 100,
        },
        {
          description: null,
          service_date: null,
          customer_name: null,
          service_address: null,
          quantity: 1,
          hours: null,
          unit_price: 5,
        },
      ],
    })
  })

  it('sends no due date, notes or terms when they are empty and forwards cleaning_job_ids', () => {
    const input = toSaveInput(
      {
        ...filled,
        due_date: null,
        notes: '   ',
        terms_and_conditions: ' ',
        cleaning_job_ids: ['j1', 'j2'],
      },
      {
        invoiceId: null,
        expectedUpdatedAt: null,
        templateId: 't1',
        replaceDraftIds: ['d1'],
      },
    )
    expect(input).toMatchObject({
      invoiceId: null,
      dueDate: null,
      notes: null,
      termsAndConditions: null,
      cleaningJobIds: ['j1', 'j2'],
      replaceDraftIds: ['d1'],
    })
  })
})
