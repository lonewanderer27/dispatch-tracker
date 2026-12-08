import { Col, Form, Input } from 'antd'

interface Props {
  /** Where the contact sits in the form: `[]` when the whole form is the contact, else a path such as `['new_contact']`. */
  namePath: (string | number)[]
}

/**
 * The contact form fields, as columns for the parent `<Row>`. Edit Client uses it with the whole form
 * as the contact, Create Client with the values under `new_contact`.
 */
export function ContactFields({ namePath }: Props) {
  return (
    <>
      <Col xs={24} lg={6}>
        <Form.Item
          label="First name"
          name={[...namePath, 'first_name']}
          rules={[
            { required: true, whitespace: true, message: 'First name is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col xs={24} lg={6}>
        <Form.Item
          label="Last name"
          name={[...namePath, 'last_name']}
          rules={[
            { required: true, whitespace: true, message: 'Last name is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col xs={24} lg={12}>
        <Form.Item
          label="Contact number"
          name={[...namePath, 'contact_no']}
          rules={[{ required: true, whitespace: true, message: 'Contact number is required' }]}
        >
          <Input placeholder="As entered, e.g. +61 400 000 000" />
        </Form.Item>
      </Col>
      <Col xs={24} lg={12}>
        <Form.Item
          label="Messenger link"
          name={[...namePath, 'messenger_link']}
          rules={[{ max: 500, message: 'Keep it under 500 characters' }]}
        >
          <Input placeholder="Optional, e.g. https://m.me/username" />
        </Form.Item>
      </Col>
      <Col xs={24} lg={12}>
        <Form.Item
          label="WhatsApp"
          name={[...namePath, 'whatsapp']}
          rules={[{ max: 50, message: 'Keep it under 50 characters' }]}
        >
          <Input inputMode="tel" placeholder="Optional, e.g. +61 400 000 000" />
        </Form.Item>
      </Col>
    </>
  )
}
