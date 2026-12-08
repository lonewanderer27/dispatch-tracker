import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ClientContactDetails } from '@/features/clients/components/ClientContactDetails'

const amy = {
  id: '1',
  first_name: 'Amy',
  last_name: 'Adams',
  contact_no: '0400 000 001',
  messenger_link: 'https://m.me/amy',
  whatsapp: '+61 400 000 001',
}

describe('ClientContactDetails', () => {
  it('shows a dash when there are no contacts', () => {
    render(<ClientContactDetails clientName="Xavier Ashby" contacts={[]} />)
    expect(screen.getByText('-')).toBeInTheDocument()
  })

  it('shows the contact name, and its number, WhatsApp and Messenger', () => {
    render(<ClientContactDetails clientName="Xavier Ashby" contacts={[amy]} />)
    expect(screen.getByText('Amy Adams')).toBeInTheDocument()
    expect(screen.getByText('0400 000 001')).toBeInTheDocument()
    expect(screen.getByText('+61 400 000 001')).toBeInTheDocument()
    expect(screen.getByText('https://m.me/amy')).toBeInTheDocument()
    expect(screen.getByLabelText('Contact number')).toBeInTheDocument()
    expect(screen.getByLabelText('WhatsApp')).toBeInTheDocument()
    expect(screen.getByLabelText('Messenger')).toBeInTheDocument()
  })

  it('leaves out the name when it is the same as the client name', () => {
    render(
      <ClientContactDetails
        clientName="Amy Adams"
        contacts={[{ ...amy, messenger_link: null, whatsapp: null }]}
      />,
    )
    expect(screen.queryByText('Amy Adams')).not.toBeInTheDocument()
    expect(screen.getByText('0400 000 001')).toBeInTheDocument()
  })

  it('lists the contacts in name order, each with its own details', () => {
    render(
      <ClientContactDetails
        clientName="Xavier Ashby"
        contacts={[
          {
            ...amy,
            id: '2',
            first_name: 'Zoe',
            last_name: 'Young',
            contact_no: '0400 000 002',
            whatsapp: null,
            messenger_link: null,
          },
          { ...amy, messenger_link: null, whatsapp: null },
        ]}
      />,
    )
    const names = screen.getAllByText(/Amy Adams|Zoe Young/).map((el) => el.textContent)
    expect(names).toEqual(['Amy Adams', 'Zoe Young'])
    expect(screen.getByText('0400 000 002')).toBeInTheDocument()
  })
})
