import { Col, Divider, Form, Input, Row } from 'antd'

/**
 * The contact section of the company forms. These fields are the company's own columns (companies),
 * so their names are top-level. The email is required; the contact number, messenger link and WhatsApp
 * are optional.
 */
export function CompanyContactFields() {
  return (
    <>
      <Divider orientation="left">Contact</Divider>
      <Row gutter={16}>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="Email"
            name="email"
            rules={[{ required: true, whitespace: true, message: 'Email is required' }]}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="Contact number"
            name="contact_no"
            rules={[{ max: 50, message: 'Keep it to 50 characters' }]}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item label="Messenger link" name="messenger_link">
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item label="WhatsApp" name="whatsapp">
            <Input />
          </Form.Item>
        </Col>
      </Row>
    </>
  )
}
