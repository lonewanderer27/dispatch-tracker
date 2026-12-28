import { Col, Divider, Flex, Row, Skeleton, Typography } from 'antd'
import { ProfileBasicInfoCard } from '@/features/profile/components/ProfileBasicInfoCard'
import { ProfileOverviewCard } from '@/features/profile/components/ProfileOverviewCard'
import { ProfilePasswordCard } from '@/features/profile/components/ProfilePasswordCard'
import { useOwnProfile } from '@/features/profile/hooks/useOwnProfile'
import { Card } from '@/shared/ui/Card'
import { ThemePicker } from '@/shared/theme/ThemePicker'
import { usePreferredTheme } from '@/shared/theme/usePreferredTheme'
import { TimeZonePicker } from '@/shared/time-zone/TimeZonePicker'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

export function ProfileShow() {
  const { timeZone, isLoaded, save, isSaving } = usePreferredTimeZone()
  const theme = usePreferredTheme()
  const ownProfile = useOwnProfile()

  return (
    <>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Profile
      </Typography.Title>
      <Flex vertical gap={16} style={{ maxWidth: 1120 }}>
        <ProfileOverviewCard
          isLoaded={ownProfile.isLoaded}
          profile={ownProfile.profile}
          email={ownProfile.email}
          timeZone={timeZone}
        />
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={13} style={{ minWidth: 0 }}>
            <Flex vertical gap={16}>
              <Card title="Display preferences">
                {isLoaded ? (
                  <Flex vertical gap={20}>
                    <TimeZonePicker value={timeZone} saving={isSaving} onChange={save} />
                    <Divider style={{ margin: 0 }} />
                    <ThemePicker
                      value={theme.preference}
                      saving={theme.isSaving}
                      onChange={theme.save}
                    />
                  </Flex>
                ) : (
                  <Flex vertical gap={20} data-testid="profile-loading">
                    <Skeleton.Input active style={{ width: 280 }} />
                    <Skeleton.Input active style={{ width: 200 }} />
                  </Flex>
                )}
              </Card>
              <ProfileBasicInfoCard
                isLoaded={ownProfile.isLoaded}
                profile={ownProfile.profile}
                email={ownProfile.email}
                pendingEmail={ownProfile.pendingEmail}
                canEditCompany={ownProfile.canEditCompany}
                isSaving={ownProfile.isSaving}
                onSave={ownProfile.save}
              />
            </Flex>
          </Col>
          <Col xs={24} lg={11} style={{ minWidth: 0 }}>
            <ProfilePasswordCard />
          </Col>
        </Row>
      </Flex>
    </>
  )
}
