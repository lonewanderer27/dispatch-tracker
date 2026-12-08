import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { InvoiceStatusTag } from '@/features/invoices/components/InvoiceStatusTag'
import { PAID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'

describe('InvoiceStatusTag', () => {
  it('shows the status name in its colour', () => {
    render(<InvoiceStatusTag statusId={PAID_STATUS_ID} />)
    expect(screen.getByText('Paid')).toHaveClass('ant-tag-green')
  })

  it('shows Unknown for an unknown status', () => {
    render(<InvoiceStatusTag statusId="nope" />)
    expect(screen.getByText('Unknown')).toBeInTheDocument()
  })
})
