import { Avatar, Divider, Flex, Skeleton, Tag, Typography, theme } from 'antd'
import { SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { Card } from '@/shared/ui/Card'
import type { UserRow } from '@/types/db'

interface Props {
  isLoaded: boolean
  profile: UserRow | undefined
  email: string
  timeZone: string
}

function TimestampStat({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <Flex vertical gap={2}>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {label}
      </Typography.Text>
      <Typography.Text style={{ fontSize: 13 }} data-testid={testId}>
        {value}
      </Typography.Text>
    </Flex>
  )
}

/** Top summary card showing the signed-in user's identity, role, company, and audit timestamps. */
export function ProfileOverviewCard({ isLoaded, profile, email, timeZone }: Props) {
  const { token } = theme.useToken()

  if (!isLoaded || !profile) {
    return (
      <Card>
        <div data-testid="profile-overview-loading">
          <Skeleton active avatar paragraph={{ rows: 1 }} />
        </div>
      </Card>
    )
  }

  const trimmedName = profile.display_name.trim()
  const heading = trimmedName === '' ? email : trimmedName
  const showSubtitleEmail = trimmedName !== '' && email !== ''

  return (
    <Card>
      <Flex justify="space-between" align="center" wrap gap={16}>
        <Flex align="center" gap={16} style={{ minWidth: 0, flex: '1 1 280px' }}>
          <Avatar size={48} style={{ backgroundColor: token.colorFillSecondary, flexShrink: 0 }}>
            <span aria-hidden="true">🦊</span>
          </Avatar>
          <Flex vertical gap={4} style={{ minWidth: 0 }}>
            <Flex align="center" wrap gap={8}>
              <Typography.Title
                level={4}
                style={{ margin: 0, overflowWrap: 'anywhere' }}
                data-testid="profile-overview-name"
              >
                {heading}
              </Typography.Title>
              <Tag
                color={profile.role_id === SUPER_ADMIN_ROLE_ID ? 'red' : 'default'}
                style={{ marginInlineEnd: 0 }}
                data-testid="profile-role"
              >
                {profile.role_id === null ? 'No role' : (profile.roles?.name ?? 'Unknown')}
              </Tag>
              <span data-testid="profile-company">
                {profile.companies ? (
                  <CompanyTag company={profile.companies} style={{ marginInlineEnd: 0 }} />
                ) : (
                  <Tag style={{ marginInlineEnd: 0 }}>No company</Tag>
                )}
              </span>
            </Flex>
            {showSubtitleEmail ? (
              <Typography.Text
                type="secondary"
                style={{ overflowWrap: 'anywhere' }}
                data-testid="profile-overview-email"
              >
                {email}
              </Typography.Text>
            ) : null}
          </Flex>
        </Flex>

        <Flex
          align="center"
          wrap
          gap={16}
          style={{
            padding: '8px 14px',
            borderRadius: token.borderRadiusLG,
            background: token.colorFillAlter,
            border: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <TimestampStat
            label="Created"
            value={formatSchedule(profile.created_at, timeZone)}
            testId="profile-created-at"
          />
          <Divider type="vertical" style={{ height: 28, margin: 0 }} />
          <TimestampStat
            label="Last Updated"
            value={formatSchedule(profile.updated_at, timeZone)}
            testId="profile-updated-at"
          />
        </Flex>
      </Flex>
    </Card>
  )
}
