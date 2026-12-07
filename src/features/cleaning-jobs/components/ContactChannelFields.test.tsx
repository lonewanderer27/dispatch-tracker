import { render, screen } from '@testing-library/react'
import { Form, Row } from 'antd'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ContactChannelFields } from '@/features/cleaning-jobs/components/ContactChannelFields'

const useContactChannels = vi.fn()

vi.mock('@/features/cleaning-jobs/hooks/useContactChannels', () => ({
  useContactChannels: (id: unknown) => useContactChannels(id) as unknown,
}))

function renderFields() {
  return render(
    <Form>
      <Row>
        <ContactChannelFields contactId="k1" />
      </Row>
    </Form>,
  )
}

beforeEach(() => {
  useContactChannels.mockReset()
})

describe('ContactChannelFields', () => {
  it('shows the Messenger link and the WhatsApp number, read-only', () => {
    useContactChannels.mockReturnValue({
      messenger_link: 'https://m.me/ada',
      whatsapp: '+61 400 000 000',
    })
    renderFields()
    expect(screen.getByLabelText('Messenger')).toHaveValue('https://m.me/ada')
    expect(screen.getByLabelText('Messenger')).toHaveAttribute('readonly')
    expect(screen.getByLabelText('WhatsApp')).toHaveValue('+61 400 000 000')
  })

  it('leaves out the field a contact does not have', () => {
    useContactChannels.mockReturnValue({ messenger_link: null, whatsapp: '+61 400 000 000' })
    renderFields()
    expect(screen.queryByLabelText('Messenger')).not.toBeInTheDocument()
    expect(screen.getByLabelText('WhatsApp')).toBeInTheDocument()
  })

  it('shows nothing for a blank value, or before the contact has loaded', () => {
    useContactChannels.mockReturnValue({ messenger_link: '  ', whatsapp: null })
    const { unmount } = renderFields()
    expect(screen.queryByLabelText('Messenger')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('WhatsApp')).not.toBeInTheDocument()
    unmount()

    useContactChannels.mockReturnValue(undefined)
    renderFields()
    expect(screen.queryByLabelText('Messenger')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('WhatsApp')).not.toBeInTheDocument()
  })
})
