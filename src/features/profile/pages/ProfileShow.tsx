import { Skeleton, Typography } from 'antd'
import { Card } from '@/shared/ui/Card'
import { ThemePicker } from '@/shared/theme/ThemePicker'
import { usePreferredTheme } from '@/shared/theme/usePreferredTheme'
import { TimeZonePicker } from '@/shared/time-zone/TimeZonePicker'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

export function ProfileShow() {
  const { timeZone, isLoaded, save, isSaving } = usePreferredTimeZone()
  const theme = usePreferredTheme()

  return (
    <>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Profile
      </Typography.Title>
      <Card title="Display preferences">
        {isLoaded ? (
          <>
            <TimeZonePicker value={timeZone} saving={isSaving} onChange={save} />
            <ThemePicker value={theme.preference} saving={theme.isSaving} onChange={theme.save} />
          </>
        ) : (
          <div data-testid="profile-loading">
            <Skeleton.Input active style={{ width: 280 }} />
          </div>
        )}
      </Card>
    </>
  )
}
