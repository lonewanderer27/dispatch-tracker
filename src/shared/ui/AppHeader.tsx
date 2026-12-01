import { useGetIdentity } from '@refinedev/core'
import { Avatar, Button, Layout, theme } from 'antd'
import { useNavigate } from 'react-router'

interface Identity {
  name?: string
}

// The top bar of the signed-in layout. Same look as Refine's default header. The user's avatar and
// name form a button that opens their profile page, with the same hover as the other buttons.
export function AppHeader() {
  const { token } = theme.useToken()
  const { data: identity } = useGetIdentity<Identity>()
  const navigate = useNavigate()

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
      <Button
        type="text"
        size="large"
        onClick={() => {
          void navigate('/profile')
        }}
      >
        <span aria-hidden="true">
          <Avatar size="small" style={{ backgroundColor: token.colorFillSecondary }}>
            🦊
          </Avatar>
        </span>
        <span style={{ fontWeight: 600 }}>{identity.name}</span>
      </Button>
    </Layout.Header>
  )
}
