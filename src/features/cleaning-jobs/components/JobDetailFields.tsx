import { useId } from 'react'
import { Col, Form, InputNumber } from 'antd'
import { FIELD_COL, MAX_HOURS, MAX_TOTAL_RATE } from '@/features/cleaning-jobs/utils/createJobForm'
import { formatHours } from '@/features/cleaning-jobs/utils/hoursFormat'

interface Props {
  /** True once the job is In Progress or onwards; hours can no longer be edited here. */
  hoursLocked?: boolean
  /** Latest extended hours from `cleaning_jobs_hour_durations`, if any. */
  extendedHours?: number
  /** Original designated hours (`cleaning_jobs.hours`) shown in the hint when extended. */
  originalHours?: number
}

/** "Job details" hours and total rate: two columns, meant to sit inside the page's `Row`. */
export function JobDetailFields({ hoursLocked = false, extendedHours, originalHours }: Props) {
  const extendedInputId = useId()
  const showExtended =
    hoursLocked &&
    extendedHours !== undefined &&
    originalHours !== undefined &&
    extendedHours !== originalHours

  return (
    <>
      <Col {...FIELD_COL}>
        {showExtended ? (
          <>
            <Form.Item name="hours" hidden>
              <InputNumber />
            </Form.Item>
            <Form.Item
              label="Hours"
              htmlFor={extendedInputId}
              extra={`Extended from ${formatHours(originalHours)}. Locked once In Progress.`}
            >
              <InputNumber
                id={extendedInputId}
                value={extendedHours}
                disabled
                style={{ width: '100%' }}
              />
            </Form.Item>
          </>
        ) : (
          <Form.Item
            label="Hours"
            name="hours"
            extra={
              hoursLocked
                ? 'Locked once In Progress. Extend In Progress jobs from the Cleaning Jobs list or view page.'
                : `Whole hours, from 1 to ${String(MAX_HOURS)}.`
            }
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
            <InputNumber
              min={1}
              max={MAX_HOURS}
              precision={0}
              disabled={hoursLocked}
              style={{ width: '100%' }}
            />
          </Form.Item>
        )}
      </Col>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Total rate (CAD)"
          name="total_rate"
          extra="Total flat rate for the whole job (not hourly)."
          rules={[
            {
              required: true,
              type: 'number',
              min: 0,
              max: MAX_TOTAL_RATE,
              message: 'Enter a total rate from 0 to 99,999,999.99',
            },
          ]}
        >
          <InputNumber
            min={0}
            max={MAX_TOTAL_RATE}
            precision={2}
            prefix="$"
            style={{ width: '100%' }}
          />
        </Form.Item>
      </Col>
    </>
  )
}
