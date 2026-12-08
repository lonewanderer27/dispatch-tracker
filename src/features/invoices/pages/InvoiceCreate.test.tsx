import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { InvoiceCreate } from '@/features/invoices/pages/InvoiceCreate'
import type { InvoiceFormValues } from '@/features/invoices/utils/invoiceForm'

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

describe('InvoiceCreate', () => {
  it('opens the form for a new invoice, billed to a client and dated today', () => {
    render(<InvoiceCreate />)
    expect(screen.getByRole('heading', { name: 'Create invoice' })).toBeInTheDocument()
    const props = formProps.mock.lastCall?.[0] as {
      invoiceId: string | null
      expectedUpdatedAt: string | null
      initialValues: InvoiceFormValues
    }
    expect(props.invoiceId).toBeNull()
    expect(props.expectedUpdatedAt).toBeNull()
    expect(props.initialValues.bill_to_kind).toBe('client')
    expect(props.initialValues.lines).toHaveLength(1)
  })
})
