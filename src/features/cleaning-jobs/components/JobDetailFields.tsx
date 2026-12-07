import { Col, Form, InputNumber } from 'antd'
import { FIELD_COL, MAX_HOURS, MAX_RATE } from '@/features/cleaning-jobs/utils/createJobForm'

/** "Job details" hours and rate: two columns, meant to sit inside the page's `Row`. */
export function JobDetailFields() {
  return (
    <>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Estimated hours"
          name="est_hours"
          extra={`Whole hours, from 1 to ${String(MAX_HOURS)}.`}
          rules={[
            {
              required: true,
              type: 'number',
              min: 1,
              max: MAX_HOURS,
              message: `Enter a whole number of hours from 1 to ${String(MAX_HOURS)}`,
            },
          ]}
        >
          <InputNumber min={1} max={MAX_HOURS} precision={0} style={{ width: '100%' }} />
        </Form.Item>
      </Col>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Rate (CAD)"
          name="rate"
          rules={[
            {
              required: true,
              type: 'number',
              min: 0,
              max: MAX_RATE,
              message: 'Enter a rate from 0 to 99,999,999.99',
            },
          ]}
        >
          <InputNumber min={0} max={MAX_RATE} precision={2} prefix="$" style={{ width: '100%' }} />
        </Form.Item>
      </Col>
    </>
  )
}
