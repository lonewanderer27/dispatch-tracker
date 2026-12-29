import { lazy } from 'react'
import { ToolOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const ItemList = lazy(() =>
  import('@/features/items/pages/ItemList').then((m) => ({ default: m.ItemList })),
)
const ItemCreate = lazy(() =>
  import('@/features/items/pages/ItemCreate').then((m) => ({ default: m.ItemCreate })),
)
const ItemEdit = lazy(() =>
  import('@/features/items/pages/ItemEdit').then((m) => ({ default: m.ItemEdit })),
)

export const itemsFeature: FeatureModule = {
  resource: {
    name: 'items',
    list: '/items',
    create: '/items/create',
    edit: '/items/edit/:id',
    meta: { label: 'Items', icon: <ToolOutlined /> },
  },
  routes: (
    <Route path="/items">
      <Route index element={<ItemList />} />
      <Route
        path="create"
        element={
          <CanAccess resource="items" action="create" fallback={<Navigate to="/items" replace />}>
            <ItemCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess resource="items" action="edit" fallback={<Navigate to="/items" replace />}>
            <ItemEdit />
          </CanAccess>
        }
      />
    </Route>
  ),
}
