import { useId } from 'react'
import { Flex, Radio, Typography } from 'antd'
import { THEME_LABELS, THEME_PREFERENCES, type ThemePreference } from '@/shared/theme/themeMode'

interface Props {
  value: ThemePreference
  saving: boolean
  onChange: (preference: ThemePreference) => void
}

const OPTIONS = THEME_PREFERENCES.map((preference) => ({
  label: THEME_LABELS[preference],
  value: preference,
}))

/** Lets the user choose between following the device (Auto), Light and Dark. */
export function ThemePicker({ value, saving, onChange }: Props) {
  const labelId = useId()

  return (
    <Flex vertical gap={8}>
      <Flex vertical gap={2}>
        <Typography.Text id={labelId} strong>
          Theme
        </Typography.Text>
        <Typography.Text type="secondary">Auto follows your device&apos;s setting.</Typography.Text>
      </Flex>
      <div>
        <Radio.Group
          aria-labelledby={labelId}
          optionType="button"
          value={value}
          options={OPTIONS}
          disabled={saving}
          onChange={(event) => {
            onChange(event.target.value as ThemePreference)
          }}
        />
      </div>
    </Flex>
  )
}
