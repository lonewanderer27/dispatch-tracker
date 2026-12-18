import { lazy } from 'react'
import { UserOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const ProfileShow = lazy(() =>
  import('@/features/profile/pages/ProfileShow').then((m) => ({ default: m.ProfileShow })),
)

// The signed-in user's own settings. Opened from the name in the top bar, so it is hidden from the sidebar.
export const profileFeature: FeatureModule = {
  resource: {
    name: 'profile',
    list: '/profile',
    meta: { label: 'Profile', icon: <UserOutlined />, hide: true },
  },
  routes: <Route path="/profile" element={<ProfileShow />} />,
}
