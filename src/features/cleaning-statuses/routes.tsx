import { lazy } from 'react'
import { ClockCircleOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const CleaningStatusList = lazy(() =>
  import('@/features/cleaning-statuses/pages/CleaningStatusList').then((m) => ({
    default: m.CleaningStatusList,
  })),
)
const CleaningStatusCreate = lazy(() =>
  import('@/features/cleaning-statuses/pages/CleaningStatusCreate').then((m) => ({
    default: m.CleaningStatusCreate,
  })),
)
const CleaningStatusEdit = lazy(() =>
  import('@/features/cleaning-statuses/pages/CleaningStatusEdit').then((m) => ({
    default: m.CleaningStatusEdit,
  })),
)

export const cleaningStatusesFeature: FeatureModule = {
  resource: {
    name: 'cleaning_statuses',
    list: '/cleaning-statuses',
    create: '/cleaning-statuses/create',
    edit: '/cleaning-statuses/edit/:id',
    meta: { label: 'Cleaning statuses', icon: <ClockCircleOutlined /> },
  },
  routes: (
    <Route path="/cleaning-statuses">
      <Route index element={<CleaningStatusList />} />
      <Route path="create" element={<CleaningStatusCreate />} />
      <Route path="edit/:id" element={<CleaningStatusEdit />} />
    </Route>
  ),
}
