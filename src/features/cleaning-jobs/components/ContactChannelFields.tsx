import { Col, Form, Input } from 'antd'
import { useContactChannels } from '@/features/cleaning-jobs/hooks/useContactChannels'
import { FIELD_COL } from '@/features/cleaning-jobs/utils/createJobForm'

/**
 * The chosen contact's Messenger link and WhatsApp number, read-only, one column each. A field with
 * no value is left out, so a contact with neither shows nothing. Goes inside a `Row`, under the
 * Contact field. They are edited on the Contacts page.
 */
export function ContactChannelFields({ contactId }: { contactId: string | undefined }) {
  const channels = useContactChannels(contactId)
  const messenger = channels?.messenger_link?.trim() ?? ''
  const whatsApp = channels?.whatsapp?.trim() ?? ''
  return (
    <>
      {messenger === '' ? null : (
        <Col {...FIELD_COL}>
          <Form.Item label="Messenger" htmlFor="contact-messenger">
            <Input id="contact-messenger" value={messenger} readOnly />
          </Form.Item>
        </Col>
      )}
      {whatsApp === '' ? null : (
        <Col {...FIELD_COL}>
          <Form.Item label="WhatsApp" htmlFor="contact-whatsapp">
            <Input id="contact-whatsapp" value={whatsApp} readOnly />
          </Form.Item>
        </Col>
      )}
    </>
  )
}
