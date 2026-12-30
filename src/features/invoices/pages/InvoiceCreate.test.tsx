import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { InvoiceCreate } from '@/features/invoices/pages/InvoiceCreate'
import {
  DEFAULT_INVOICE_TERMS,
  type InvoiceFormValues,
} from '@/features/invoices/utils/invoiceForm'

const formProps = vi.fn()

vi.mock('@refinedev/antd', () => ({
  Create: ({ title, children }: { title: string; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}))
// The form reaches the Supabase client; this test only checks what the page gives it.
vi.mock('@/features/invoices/components/InvoiceForm', () => ({
  InvoiceForm: (props: unknown) => {
    formProps(props)
    return <div>invoice form</div>
  },
}))

const ISSUER = 'b0000000-0000-0000-0000-000000000001'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'

function renderCreate(url = '/invoices/create') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <InvoiceCreate />
    </MemoryRouter>,
  )
}

function lastProps() {
  return formProps.mock.lastCall?.[0] as {
    invoiceId: string | null
    expectedUpdatedAt: string | null
    initialValues: InvoiceFormValues
    replaceDraftIds: string[] | null
  }
}

describe('InvoiceCreate', () => {
  it('opens the form for a new invoice, billed to a client and dated today', () => {
    renderCreate()
    expect(screen.getByRole('heading', { name: 'Create invoice' })).toBeInTheDocument()
    const props = lastProps()
    expect(props.invoiceId).toBeNull()
    expect(props.expectedUpdatedAt).toBeNull()
    expect(props.initialValues.bill_to_kind).toBe('client')
    expect(props.initialValues.notes).toContain('Business No.: 750172363')
    expect(props.initialValues.terms_and_conditions).toBe(DEFAULT_INVOICE_TERMS)
    expect(props.initialValues.lines).toHaveLength(1)
  })

  it('prefills the issuer, client, lines, job ids, and replaceDraftIds carried by the URL', () => {
    const job = 'e3000000-0000-0000-0000-000000000001'
    const draft = 'f1000000-0000-0000-0000-000000000001'
    renderCreate(
      `/invoices/create?issuer=${ISSUER}&client=${CLIENT}&description=Deep+clean&amount=150&hours=3.5` +
        `&jobs=${job}&replaceDrafts=${draft}`,
    )
    expect(lastProps().initialValues).toMatchObject({
      issued_by_company_id: ISSUER,
      client_id: CLIENT,
      cleaning_job_ids: [job],
      lines: [{ description: 'Deep clean', quantity: 1, hours: 3.5, unit_price: 150 }],
    })
    expect(lastProps().replaceDraftIds).toEqual([draft])
  })

  it('pre-selects Bill to Company when billTo=company is in the URL', () => {
    renderCreate(`/invoices/create?issuer=${ISSUER}&billTo=company`)
    expect(lastProps().initialValues).toMatchObject({
      issued_by_company_id: ISSUER,
      bill_to_kind: 'company',
    })
  })

  it('ignores bad prefill values and keeps the defaults', () => {
    renderCreate('/invoices/create?issuer=nope&client=&description=&amount=abc')
    const values = lastProps().initialValues
    expect(values.issued_by_company_id).toBeUndefined()
    expect(values.client_id).toBeUndefined()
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
})
