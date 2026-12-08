import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'
import type { ClientProperty } from '@/types/db'

function property(id: string, address: string): ClientProperty {
  return {
    id,
    client_id: 'c1',
    property_type_id: 't1',
    sqft: null,
    address_line_1: address,
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0N3',
    country_code: 'CA',
    parking_instructions: null,
    summary_address: address,
  }
}

describe('ClientPropertyAddresses', () => {
  it('shows nothing while loading', () => {
    const { container } = render(<ClientPropertyAddresses properties={[]} isLoaded={false} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('says there are no properties', () => {
    render(<ClientPropertyAddresses properties={[]} isLoaded />)
    expect(screen.getByText('No properties')).toBeInTheDocument()
  })

  it('shows each address as a Google Maps link', () => {
    render(
      <ClientPropertyAddresses
        properties={[property('p1', '1 Main St, Edmonton'), property('p2', '2 Side St, Leduc')]}
        isLoaded
      />,
    )
    expect(screen.getByRole('link', { name: /1 Main St, Edmonton/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /2 Side St, Leduc/ })).toBeInTheDocument()
  })
})
