import { Col, DatePicker, Form, InputNumber, Row } from 'antd'
import type { Dayjs } from 'dayjs'

interface Props {
  /** True on the Hours modal (always required); false on Create/Edit/Link pages (optional). */
  required: boolean
  hoursLabel?: string
  hoursPlaceholder?: string
}

/**
 * Shared Hours, Effective from, and Effective until form items. When `required` is false, leaving
 * Hours empty disables the date inputs so editing a cleaner's name/companies does not touch hours.
 */
export function CapacityHoursFields({
  required,
  hoursLabel = 'Hours',
  hoursPlaceholder = required ? 'e.g. 40' : 'Optional, e.g. 40',
}: Props) {
  const form = Form.useFormInstance()
  const hours = Form.useWatch('hours', form) as number | null | undefined
  const effectiveFrom = Form.useWatch('effective_from', form) as Dayjs | null | undefined
  const hasHours = hours !== null && hours !== undefined
  const datesEnabled = required || hasHours

  return (
    <Row gutter={12}>
      <Col span={24}>
        <Form.Item
          label={hoursLabel}
          name="hours"
          rules={[
            {
              required,
              type: 'number',
              min: 0,
              message: 'Enter a whole number of hours (0 or more)',
            },
          ]}
        >
          <InputNumber
            min={0}
            precision={0}
            suffix="hrs"
            placeholder={hoursPlaceholder}
            style={{ width: '100%' }}
          />
        </Form.Item>
      </Col>
      <Col xs={24} sm={12}>
        <Form.Item
          label="Effective from"
          name="effective_from"
          rules={[
            {
              required: datesEnabled,
              message: 'Pick when this change takes effect',
            },
          ]}
        >
          <DatePicker allowClear={false} disabled={!datesEnabled} style={{ width: '100%' }} />
        </Form.Item>
      </Col>
      <Col xs={24} sm={12}>
        <Form.Item
          label="Effective until"
          name="effective_to"
          extra="Leave blank for ongoing."
          dependencies={['effective_from']}
          rules={[
            ({ getFieldValue }) => ({
              validator: (_rule, end: Dayjs | null | undefined) => {
                if (!datesEnabled || !end) return Promise.resolve()
                const start = getFieldValue('effective_from') as Dayjs | undefined
                if (!start || !end.isBefore(start, 'day')) return Promise.resolve()
                return Promise.reject(new Error('Effective until cannot be before effective from'))
              },
            }),
          ]}
        >
          <DatePicker
            allowClear
            placeholder="Ongoing"
            disabled={!datesEnabled}
            disabledDate={(day) => (effectiveFrom ? day.isBefore(effectiveFrom, 'day') : false)}
            style={{ width: '100%' }}
          />
        </Form.Item>
      </Col>
    </Row>
  )
}
