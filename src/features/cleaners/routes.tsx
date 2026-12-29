import { lazy } from 'react'
import { UserOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const CleanerList = lazy(() =>
  import('@/features/cleaners/pages/CleanerList').then((m) => ({ default: m.CleanerList })),
)
const CleanerCreate = lazy(() =>
  import('@/features/cleaners/pages/CleanerCreate').then((m) => ({ default: m.CleanerCreate })),
)
const CleanerEdit = lazy(() =>
  import('@/features/cleaners/pages/CleanerEdit').then((m) => ({ default: m.CleanerEdit })),
)
const CompanyCleanerCreate = lazy(() =>
  import('@/features/cleaners/pages/CompanyCleanerCreate').then((m) => ({
    default: m.CompanyCleanerCreate,
  })),
)

export const cleanersFeature: FeatureModule = {
  resource: {
    name: 'cleaners',
    list: '/cleaners',
    create: '/cleaners/create',
    edit: '/cleaners/edit/:id',
    meta: { label: 'Cleaners', icon: <UserOutlined /> },
  },
  routes: (
    <Route path="/cleaners">
      <Route index element={<CleanerList />} />
      <Route
        path="create"
        element={
          <CanAccess
            resource="cleaners"
            action="create"
            fallback={<Navigate to="/cleaners" replace />}
          >
            <CleanerCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="cleaners"
            action="edit"
            fallback={<Navigate to="/cleaners" replace />}
          >
            <CleanerEdit />
          </CanAccess>
        }
      />
      <Route
        path="link-companies"
        element={
          <CanAccess
            resource="company_cleaners"
            action="create"
            fallback={<Navigate to="/cleaners" replace />}
          >
            <CompanyCleanerCreate />
          </CanAccess>
        }
      />
    </Route>
  ),
}
