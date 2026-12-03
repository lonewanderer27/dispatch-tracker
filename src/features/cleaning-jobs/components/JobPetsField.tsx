import { Col, Form, Input } from 'antd'
import { MAX_PETS } from '@/features/cleaning-jobs/utils/createJobForm'

/**
 * The pets field: the last item of the Client section on both screens. A full-width column, so it
 * goes inside the `Row` of the Client section.
 */
export function JobPetsField() {
  return (
    <Col span={24}>
      <Form.Item
        label="Pets"
        name="pets"
        rules={[{ max: MAX_PETS, message: `Keep it under ${String(MAX_PETS)} characters` }]}
      >
        <Input.TextArea rows={2} placeholder="Optional, for example two dogs, one is nervous" />
      </Form.Item>
    </Col>
  )
}
