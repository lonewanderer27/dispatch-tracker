import { lazy } from 'react'
import { EnvironmentOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const AreaList = lazy(() =>
  import('@/features/areas/pages/AreaList').then((m) => ({ default: m.AreaList })),
)
const AreaCreate = lazy(() =>
  import('@/features/areas/pages/AreaCreate').then((m) => ({ default: m.AreaCreate })),
)
const AreaEdit = lazy(() =>
  import('@/features/areas/pages/AreaEdit').then((m) => ({ default: m.AreaEdit })),
)

export const areasFeature: FeatureModule = {
  resource: {
    name: 'areas',
    list: '/areas',
    create: '/areas/create',
    edit: '/areas/edit/:id',
    meta: { label: 'Areas', icon: <EnvironmentOutlined /> },
  },
  routes: (
    <Route path="/areas">
      <Route index element={<AreaList />} />
      <Route
        path="create"
        element={
          <CanAccess resource="areas" action="create" fallback={<Navigate to="/areas" replace />}>
            <AreaCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess resource="areas" action="edit" fallback={<Navigate to="/areas" replace />}>
            <AreaEdit />
          </CanAccess>
        }
      />
    </Route>
  ),
}
