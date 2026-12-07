import { Col, Form, Input } from 'antd'

/**
 * "Job details" notes. It sits after Pets in the page's `Row` and takes the rest of the row: 16 of 24
 * columns from lg (Pets has 8), half from md, and the full width below md.
 */
export function JobNotesField() {
  return (
    <Col xs={24} md={12} lg={16}>
      <Form.Item
        label="Notes"
        name="notes"
        rules={[{ max: 2000, message: 'Keep it under 2000 characters' }]}
      >
        <Input.TextArea rows={3} placeholder="Optional" />
      </Form.Item>
    </Col>
  )
}
