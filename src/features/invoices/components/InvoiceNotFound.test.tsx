import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { InvoiceNotFound } from '@/features/invoices/components/InvoiceNotFound'

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>
}

describe('InvoiceNotFound', () => {
  it('says the invoice was not found and goes back to the list', async () => {
    render(
      <MemoryRouter initialEntries={['/invoices/show/nope']}>
        <InvoiceNotFound />
        <LocationProbe />
      </MemoryRouter>,
    )
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back to invoices' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/invoices')
  })

  it('shows the load error', () => {
    render(
      <MemoryRouter>
        <InvoiceNotFound error={new Error('permission denied')} />
      </MemoryRouter>,
    )
    expect(screen.getByText('The invoice could not be loaded')).toBeInTheDocument()
    expect(screen.getByText('permission denied')).toBeInTheDocument()
  })
})
