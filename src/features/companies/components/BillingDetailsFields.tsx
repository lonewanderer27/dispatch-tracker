import { Col, Divider, Form, Input, InputNumber, Row } from 'antd'

const B = 'company_billing_details'

const REQUIRED = (label: string) => [
  { required: true, whitespace: true, message: `${label} is required` },
]

/**
 * The billing and address section of the company forms: company_billing_details. Invoice email, GST
 * percent and the address are required; address line 2 is optional. Every row has four columns on a
 * wide screen, two from tablet width and one on a phone. The fields sit under `company_billing_details`
 * in the form values. Keep them mounted (no Collapse or Tabs): a field that is not mounted is left out of
 * the form values, and the save would clear it.
 */
export function BillingDetailsFields() {
  return (
    <>
      <Divider orientation="left">Billing and address</Divider>
      <Row gutter={16}>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="Billing name"
            name={[B, 'name']}
            rules={[{ max: 200, message: 'Keep it under 200 characters' }]}
          >
            <Input placeholder="Optional" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="Invoice email"
            name={[B, 'invoice_email']}
            rules={REQUIRED('Invoice email')}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="GST percent"
            name={[B, 'gst_percent']}
            rules={[{ required: true, message: 'GST percent is required' }]}
          >
            <InputNumber min={0} max={100} suffix="%" style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="Address line 1"
            name={[B, 'address_line_1']}
            rules={REQUIRED('Address line 1')}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item label="Address line 2" name={[B, 'address_line_2']}>
            <Input />
          </Form.Item>
        </Col>
      </Row>
      <Row gutter={16}>
        <Col xs={24} md={12} xl={6}>
          <Form.Item label="City" name={[B, 'city']} rules={REQUIRED('City')}>
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="Province or state"
            name={[B, 'province_state']}
            rules={REQUIRED('Province or state')}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item label="Postal code" name={[B, 'postal_code']} rules={REQUIRED('Postal code')}>
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Form.Item
            label="Country code"
            name={[B, 'country_code']}
            normalize={(value: string) => value.toUpperCase()}
            rules={[
              { required: true, whitespace: true, message: 'Country code is required' },
              { pattern: /^[A-Z]{2}$/, message: 'Two letters, for example CA' },
            ]}
          >
            <Input maxLength={2} />
          </Form.Item>
        </Col>
      </Row>
    </>
  )
}
