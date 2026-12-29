import { lazy } from 'react'
import { TeamOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Outlet, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const UserEdit = lazy(() =>
  import('@/features/users/pages/UserEdit').then((m) => ({ default: m.UserEdit })),
)
const UserList = lazy(() =>
  import('@/features/users/pages/UserList').then((m) => ({ default: m.UserList })),
)

export const usersFeature: FeatureModule = {
  resource: {
    name: 'profiles',
    list: '/users',
    edit: '/users/edit/:id',
    meta: { label: 'Users', icon: <TeamOutlined /> },
  },
  routes: (
    <Route
      path="/users"
      element={
        <CanAccess resource="profiles" action="list" fallback={<Navigate to="/" replace />}>
          <Outlet />
        </CanAccess>
      }
    >
      <Route index element={<UserList />} />
      <Route
        path="edit/:id"
        element={
          <CanAccess resource="profiles" action="edit" fallback={<Navigate to="/users" replace />}>
            <UserEdit />
          </CanAccess>
        }
      />
    </Route>
  ),
}
