import { Divider, Flex, Skeleton, Typography } from 'antd'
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
      <Card title="Display preferences" style={{ maxWidth: 680 }}>
        {isLoaded ? (
          <Flex vertical gap={20}>
            <TimeZonePicker value={timeZone} saving={isSaving} onChange={save} />
            <Divider style={{ margin: 0 }} />
            <ThemePicker value={theme.preference} saving={theme.isSaving} onChange={theme.save} />
          </Flex>
        ) : (
          <Flex vertical gap={20} data-testid="profile-loading">
            <Skeleton.Input active style={{ width: 280 }} />
            <Skeleton.Input active style={{ width: 200 }} />
          </Flex>
        )}
      </Card>
    </>
  )
}
