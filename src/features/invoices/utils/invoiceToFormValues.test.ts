import { describe, expect, it } from 'vitest'
import type { InvoiceDetail } from '@/features/invoices/api/fetchInvoice'
import { DRAFT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { invoiceToFormValues } from '@/features/invoices/utils/invoiceToFormValues'

const DRAFT: InvoiceDetail = {
  id: 'i1',
  invoice_number: 'TT-20261209-01',
  invoice_date: '2026-12-09',
  due_date: '2026-12-23',
  issued_by_company_id: 'co1',
  client_id: 'c1',
  bill_to_company_id: null,
  invoice_template_id: 't1',
  invoice_status_id: DRAFT_STATUS_ID,
  description: null,
  notes: null,
  terms_and_conditions: null,
  void_reason: null,
  gst_percent: 5,
  subtotal: 240,
  gst_amount: 12,
  tip: 15,
  total: 267,
  total_hours: 0,
  show_qty: true,
  show_hours: false,
  paid_on: null,
  paid_amount: 0,
  updated_at: '2026-12-09T10:00:00.123456+00:00',
  invoice_lines: [
    {
      position: 2,
      description: 'Windows',
      service_date: null,
      customer_name: null,
      service_address: null,
      quantity: 1,
      hours: null,
      unit_price: 40,
    },
    {
      position: 1,
      description: 'Deep clean',
      service_date: '2026-11-09',
      customer_name: 'Wren Whitcombe',
      service_address: '42 Oak Ave',
      quantity: 2,
      hours: null,
      unit_price: 100,
    },
  ],
  invoice_templates: { variant: 'modern' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: null,
  clients: { name: 'Ellen Park' },
  invoice_cleaning_jobs: [
    {
      cleaning_job_id: 'j1',
      cleaning_jobs: {
        id: 'j1',
        cleaning_status_id: '10000000-0000-0000-0000-000000000004',
        created_at: '2026-11-24T09:00:00+00:00',
        schedule: '2026-12-01T09:00:00+00:00',
        description: 'Deep clean',
        total_rate: 200,
        clients: { name: 'Ellen Park' },
      },
    },
  ],
}

describe('invoiceToFormValues', () => {
  it('fills the form from a saved draft, lines in order', () => {
    const values = invoiceToFormValues(DRAFT)
    expect(values).toMatchObject({
      issued_by_company_id: 'co1',
      bill_to_kind: 'client',
      client_id: 'c1',
      bill_to_company_id: undefined,
      cleaning_job_ids: ['j1'],
      variant: 'modern',
      show_qty: true,
      show_hours: false,
      notes: '',
      terms_and_conditions: '',
      tip: 15,
      lines: [
        {
          description: 'Deep clean',
          customer_name: 'Wren Whitcombe',
          service_address: '42 Oak Ave',
          quantity: 2,
          hours: null,
          unit_price: 100,
        },
        {
          description: 'Windows',
          service_date: null,
          customer_name: '',
          service_address: '',
          quantity: 1,
          hours: null,
          unit_price: 40,
        },
      ],
    })
    expect(values.lines?.[0]?.service_date?.format('YYYY-MM-DD')).toBe('2026-11-09')
    expect(values.invoice_date?.format('YYYY-MM-DD')).toBe('2026-12-09')
    expect(values.due_date?.format('YYYY-MM-DD')).toBe('2026-12-23')
  })

  it('bills a company when the invoice has no client and preserves hours-only lines', () => {
    const values = invoiceToFormValues({
      ...DRAFT,
      client_id: null,
      bill_to_company_id: 'co2',
      due_date: null,
      show_qty: false,
      show_hours: true,
      total_hours: 4.5,
      invoice_lines: [
        {
          position: 1,
          description: null,
          service_date: '2026-11-09',
          customer_name: 'Wren Whitcombe',
          service_address: '42 Oak Ave',
          quantity: null,
          hours: 4.5,
          unit_price: 30,
        },
      ],
    })
    expect(values).toMatchObject({
      bill_to_kind: 'company',
      bill_to_company_id: 'co2',
      show_qty: false,
      show_hours: true,
      lines: [
        {
          quantity: null,
          hours: 4.5,
          unit_price: 30,
        },
      ],
    })
    expect(values.due_date).toBeNull()
  })
})
