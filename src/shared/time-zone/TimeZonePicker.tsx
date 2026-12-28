import { useId, useMemo } from 'react'
import { Button, Flex, Select, Typography } from 'antd'
import { deviceTimeZone, listTimeZones } from '@/shared/time-zone/timeZone'

interface Props {
  value: string
  saving: boolean
  onChange: (timeZone: string) => void
}

/** Lets the user choose the time zone that scheduled dates and feedback dates are shown in. */
export function TimeZonePicker({ value, saving, onChange }: Props) {
  const selectId = useId()
  const options = useMemo(() => listTimeZones().map((zone) => ({ label: zone, value: zone })), [])
  const device = deviceTimeZone()

  return (
    <Flex vertical gap={8}>
      <Flex vertical gap={2}>
        <label htmlFor={selectId}>
          <Typography.Text strong>Show times in</Typography.Text>
        </label>
        <Typography.Text type="secondary">
          Scheduled job times and feedback dates use this time zone.
        </Typography.Text>
      </Flex>
      <Flex wrap gap={8} align="center">
        <Select
          id={selectId}
          showSearch
          style={{ width: 280, maxWidth: '100%' }}
          value={value}
          options={options}
          loading={saving}
          onChange={onChange}
          data-testid="time-zone-select"
        />
        <Button
          disabled={saving || value === device}
          onClick={() => {
            onChange(device)
          }}
        >
          Use my device time zone ({device})
        </Button>
      </Flex>
    </Flex>
  )
}
