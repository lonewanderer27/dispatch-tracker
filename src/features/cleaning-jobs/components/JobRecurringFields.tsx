import { useSelect } from '@refinedev/antd'
import { Col, DatePicker, Form, Row, Select } from 'antd'
import type { Dayjs } from 'dayjs'
import { FIELD_COL } from '@/features/cleaning-jobs/utils/createJobForm'
import type { RecurringType } from '@/types/db'

/**
 * Recurring cadence selector and optional effective_period bounds (`effective_from`, `effective_to`)
 * for Create and Edit cleaning job forms.
 */
export function JobRecurringFields() {
  const form = Form.useFormInstance()
  const recurringTypeId = Form.useWatch('recurring_type_id', form) as string | undefined
  const { selectProps } = useSelect<RecurringType>({
    resource: 'recurring_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'sort_order', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  const hasRecurring = Boolean(recurringTypeId)

  return (
    <Row gutter={[24, 0]}>
      <Col {...FIELD_COL}>
        <Form.Item label="Recurring" name="recurring_type_id">
          <Select {...selectProps} allowClear placeholder="One-time (not recurring)" />
        </Form.Item>
      </Col>
      <Col {...FIELD_COL}>
        <Form.Item label="Effective from" name="effective_from">
          <DatePicker
            disabled={!hasRecurring}
            format="YYYY-MM-DD"
            placeholder="Optional start date"
            style={{ width: '100%' }}
          />
        </Form.Item>
      </Col>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Effective until"
          name="effective_to"
          dependencies={['effective_from']}
          rules={[
            ({ getFieldValue }) => ({
              validator(_, value: Dayjs | null | undefined) {
                const from = getFieldValue('effective_from') as Dayjs | null | undefined
                if (from && value?.isBefore(from, 'day')) {
                  return Promise.reject(new Error('End date cannot be before start date'))
                }
                return Promise.resolve()
              },
            }),
          ]}
        >
          <DatePicker
            disabled={!hasRecurring}
            format="YYYY-MM-DD"
            placeholder="Ongoing"
            style={{ width: '100%' }}
          />
        </Form.Item>
      </Col>
    </Row>
  )
}
