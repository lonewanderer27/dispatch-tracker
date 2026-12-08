import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ClientContactSummary } from '@/features/clients/components/ClientContactSummary'

describe('ClientContactSummary', () => {
  it('shows a dash when there are no contacts', () => {
    render(<ClientContactSummary contacts={[]} />)
    expect(screen.getByText('-')).toBeInTheDocument()
  })

  it('shows name and number per contact, in name order, and skips a missing number', () => {
    render(
      <ClientContactSummary
        contacts={[
          { id: '2', first_name: 'Zoe', last_name: 'Young', contact_no: '0400 000 002' },
          { id: '1', first_name: 'Amy', last_name: 'Adams', contact_no: null },
        ]}
      />,
    )
    const lines = screen.getAllByText(/Amy|Zoe/).map((line) => line.textContent)
    expect(lines).toEqual(['Amy Adams', 'Zoe Young, 0400 000 002'])
  })
})
