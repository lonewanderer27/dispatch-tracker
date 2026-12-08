import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { InvoiceFrame } from '@/features/invoices/components/InvoiceFrame'

describe('InvoiceFrame', () => {
  it('shows the page in an iframe that may not run scripts', () => {
    render(
      <InvoiceFrame
        html="<p>Invoice</p>"
        title="Invoice preview"
        loading={false}
        error={null}
        emptyText="Nothing yet"
      />,
    )
    const frame = screen.getByTitle('Invoice preview')
    expect(frame).toHaveAttribute('sandbox', 'allow-modals')
    expect(frame).toHaveAttribute('srcdoc', '<p>Invoice</p>')
  })

  it('says why there is no page yet', () => {
    render(
      <InvoiceFrame
        html={undefined}
        title="Invoice preview"
        loading={false}
        error={null}
        emptyText="Pick who is billed"
      />,
    )
    expect(screen.getByText('Pick who is billed')).toBeInTheDocument()
    expect(screen.queryByTitle('Invoice preview')).toBeNull()
  })

  it("shows the function's message above the last page", () => {
    render(
      <InvoiceFrame
        html="<p>Invoice</p>"
        title="Invoice preview"
        loading={false}
        error={new Error('The issuing company has no GST rate set')}
        emptyText="Nothing yet"
      />,
    )
    expect(screen.getByText('The issuing company has no GST rate set')).toBeInTheDocument()
    expect(screen.getByTitle('Invoice preview')).toBeInTheDocument()
  })
})
