import { Col, Form, Input } from 'antd'
import { MAX_PETS } from '@/features/cleaning-jobs/utils/createJobForm'

/**
 * The pets field: in the Job details section on both screens, after Property. A full-width column,
 * so it goes inside a `Row`.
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
