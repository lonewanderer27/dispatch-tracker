import { Radio, Space, Typography } from 'antd'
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
  return (
    <Space wrap style={{ marginBottom: 16 }}>
      <Typography.Text>Theme</Typography.Text>
      <Radio.Group
        optionType="button"
        value={value}
        options={OPTIONS}
        disabled={saving}
        onChange={(event) => {
          onChange(event.target.value as ThemePreference)
        }}
      />
      <Typography.Text type="secondary">Auto follows your device&apos;s setting.</Typography.Text>
    </Space>
  )
}
