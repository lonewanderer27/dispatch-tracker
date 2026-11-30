import { useGetIdentity } from '@refinedev/core'
import { Typography } from 'antd'

interface Identity {
  name?: string
}

export function DashboardPage() {
  const { data: identity } = useGetIdentity<Identity>()

  return (
    <Typography.Title level={3} style={{ margin: 0 }}>
      Welcome{identity?.name ? `, ${identity.name}` : ''}
    </Typography.Title>
  )
}
