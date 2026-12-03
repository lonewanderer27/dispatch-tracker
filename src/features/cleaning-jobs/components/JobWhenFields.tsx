import type { ReactNode } from 'react'
import { useSelect } from '@refinedev/antd'
import { Col, DatePicker, Form, Row, Select } from 'antd'
import { FIELD_COL } from '@/features/cleaning-jobs/utils/createJobForm'
import type { CleaningType } from '@/types/db'

interface Props {
  /** The time zone the date is read in; shown under the picker. */
  timeZone: string
  /** The field between the date and the cleaning type: the company when creating, the status when editing. A `Form.Item`. */
  middle: ReactNode
}

/** "When and what": the date and time, one more field (`middle`) and the cleaning types. */
export function JobWhenFields({ timeZone, middle }: Props) {
  const { selectProps } = useSelect<CleaningType>({
    resource: 'cleaning_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  return (
    <Row gutter={[24, 0]}>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Date and time"
          name="schedule"
          extra={`Times are in ${timeZone}.`}
          rules={[{ required: true, message: 'Choose the date and time' }]}
        >
          <DatePicker
            showTime={{ minuteStep: 15 }}
            format="ddd D MMM YYYY, h:mm A"
            style={{ width: '100%' }}
          />
        </Form.Item>
      </Col>
      <Col {...FIELD_COL}>{middle}</Col>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Cleaning type"
          name="cleaning_type_ids"
          rules={[{ required: true, message: 'Choose at least one cleaning type' }]}
        >
          <Select {...selectProps} mode="multiple" placeholder="Cleaning type" />
        </Form.Item>
      </Col>
    </Row>
  )
}
