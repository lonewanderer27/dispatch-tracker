import { lazy } from 'react'
import { RetweetOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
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
      <Route
        path="create"
        element={
          <CanAccess
            resource="recurring_types"
            action="create"
            fallback={<Navigate to="/recurring-types" replace />}
          >
            <RecurringTypeCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="recurring_types"
            action="edit"
            fallback={<Navigate to="/recurring-types" replace />}
          >
            <RecurringTypeEdit />
          </CanAccess>
        }
      />
    </Route>
  ),
}
