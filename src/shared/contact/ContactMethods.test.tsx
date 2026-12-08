import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ContactMethods } from '@/shared/contact/ContactMethods'

describe('ContactMethods', () => {
  it('shows a phone, WhatsApp and Messenger icon, each with its value', () => {
    render(
      <ContactMethods
        methods={{
          contact_no: '780-555-0100',
          whatsapp: '+61 400 000 000',
          messenger_link: 'https://m.me/ada',
        }}
      />,
    )
    expect(screen.getByLabelText('Contact number')).toBeInTheDocument()
    expect(screen.getByLabelText('WhatsApp')).toBeInTheDocument()
    expect(screen.getByLabelText('Messenger')).toBeInTheDocument()
    expect(screen.getByText('780-555-0100')).toBeInTheDocument()
    expect(screen.getByText('+61 400 000 000')).toBeInTheDocument()
    expect(screen.getByText('https://m.me/ada')).toBeInTheDocument()
  })

  it('shows only the icons for the values the contact has', () => {
    render(
      <ContactMethods
        methods={{ contact_no: '780-555-0100', whatsapp: null, messenger_link: '  ' }}
      />,
    )
    expect(screen.getByLabelText('Contact number')).toBeInTheDocument()
    expect(screen.queryByLabelText('WhatsApp')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Messenger')).not.toBeInTheDocument()
  })

  it('shows a value shared by two methods once, with both icons before it', () => {
    render(
      <ContactMethods
        methods={{ contact_no: '780-555-0100', whatsapp: '780-555-0100', messenger_link: null }}
      />,
    )
    expect(screen.getAllByText('780-555-0100')).toHaveLength(1)
    expect(screen.getByLabelText('Contact number')).toBeInTheDocument()
    expect(screen.getByLabelText('WhatsApp')).toBeInTheDocument()
    expect(screen.queryByLabelText('Messenger')).not.toBeInTheDocument()
  })

  it('links the Messenger value when it is a web address', () => {
    render(
      <ContactMethods
        methods={{ contact_no: null, whatsapp: null, messenger_link: 'https://m.me/ada' }}
      />,
    )
    const link = screen.getByRole('link', { name: 'https://m.me/ada' })
    expect(link).toHaveAttribute('href', 'https://m.me/ada')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('does not link a Messenger value that is not a web address', () => {
    render(
      <ContactMethods
        methods={{ contact_no: null, whatsapp: null, messenger_link: 'javascript:alert(1)' }}
      />,
    )
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByText('javascript:alert(1)')).toBeInTheDocument()
  })

  it('shows No contact details when the contact has no values, or only blank ones', () => {
    const { unmount } = render(
      <ContactMethods methods={{ contact_no: null, whatsapp: null, messenger_link: null }} />,
    )
    expect(screen.getByText('No contact details')).toBeInTheDocument()
    unmount()
    render(<ContactMethods methods={{ contact_no: '  ', whatsapp: '', messenger_link: null }} />)
    expect(screen.getByText('No contact details')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
