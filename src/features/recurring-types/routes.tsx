import { lazy } from 'react'
import { RetweetOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const RecurringTypeList = lazy(() =>
  import('@/features/recurring-types/pages/RecurringTypeList').then((m) => ({
    default: m.RecurringTypeList,
  })),
)
const RecurringTypeCreate = lazy(() =>
  import('@/features/recurring-types/pages/RecurringTypeCreate').then((m) => ({
    default: m.RecurringTypeCreate,
  })),
)
const RecurringTypeEdit = lazy(() =>
  import('@/features/recurring-types/pages/RecurringTypeEdit').then((m) => ({
    default: m.RecurringTypeEdit,
  })),
)

export const recurringTypesFeature: FeatureModule = {
  resource: {
    name: 'recurring_types',
    list: '/recurring-types',
    create: '/recurring-types/create',
    edit: '/recurring-types/edit/:id',
    meta: { label: 'Recurring types', icon: <RetweetOutlined /> },
  },
  routes: (
    <Route path="/recurring-types">
      <Route index element={<RecurringTypeList />} />
      <Route path="create" element={<RecurringTypeCreate />} />
      <Route path="edit/:id" element={<RecurringTypeEdit />} />
    </Route>
  ),
}
