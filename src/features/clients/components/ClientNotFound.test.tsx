import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ClientNotFound } from '@/features/clients/components/ClientNotFound'

function PathProbe() {
  return <div data-testid="path">{useLocation().pathname}</div>
}

describe('ClientNotFound', () => {
  it('shows 404 copy and navigates back to the clients list', async () => {
    render(
      <MemoryRouter initialEntries={['/clients/show/nope']}>
        <ClientNotFound />
        <PathProbe />
      </MemoryRouter>,
    )
    expect(screen.getByText('Client not found')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back to clients' }))
    expect(screen.getByTestId('path')).toHaveTextContent('/clients')
  })

  it('shows the load error when one is given', () => {
    render(
      <MemoryRouter>
        <ClientNotFound error={new Error('Permission denied')} />
      </MemoryRouter>,
    )
    expect(screen.getByText('The client could not be loaded')).toBeInTheDocument()
    expect(screen.getByText('Permission denied')).toBeInTheDocument()
  })
})
