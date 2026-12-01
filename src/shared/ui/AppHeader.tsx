import { useGetIdentity } from '@refinedev/core'
import { Layout, Typography, theme } from 'antd'
import { Link } from 'react-router'

interface Identity {
  name?: string
}

// The top bar of the signed-in layout. Same look as Refine's default header, but the user's name
// links to their profile page.
export function AppHeader() {
  const { token } = theme.useToken()
  const { data: identity } = useGetIdentity<Identity>()

  if (!identity?.name) return null

  return (
    <Layout.Header
      style={{
        backgroundColor: token.colorBgElevated,
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        padding: '0 24px',
        height: 64,
      }}
    >
      <Link to="/profile">
        <Typography.Text strong>{identity.name}</Typography.Text>
      </Link>
    </Layout.Header>
  )
}
