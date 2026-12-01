import { useGetIdentity } from '@refinedev/core'
import { Avatar, Button, Layout, theme } from 'antd'
import { useNavigate } from 'react-router'

interface Identity {
  name?: string
}

// The top bar of the signed-in layout. A compact version of Refine's default header (48px, not 64px),
// matching the sidebar brand row. The user's avatar and name form a button that opens their profile
// page, with the same hover as the other buttons.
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
        padding: '0 16px',
        height: 'var(--chrome-row-height)',
      }}
    >
      <Button
        type="text"
        size="middle"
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
