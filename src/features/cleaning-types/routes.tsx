import { lazy } from 'react'
import { TagsOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const CleaningTypeList = lazy(() =>
  import('@/features/cleaning-types/pages/CleaningTypeList').then((m) => ({
    default: m.CleaningTypeList,
  })),
)
const CleaningTypeCreate = lazy(() =>
  import('@/features/cleaning-types/pages/CleaningTypeCreate').then((m) => ({
    default: m.CleaningTypeCreate,
  })),
)
const CleaningTypeEdit = lazy(() =>
  import('@/features/cleaning-types/pages/CleaningTypeEdit').then((m) => ({
    default: m.CleaningTypeEdit,
  })),
)

export const cleaningTypesFeature: FeatureModule = {
  resource: {
    name: 'cleaning_types',
    list: '/cleaning-types',
    create: '/cleaning-types/create',
    edit: '/cleaning-types/edit/:id',
    meta: { label: 'Cleaning types', icon: <TagsOutlined /> },
  },
  routes: (
    <Route path="/cleaning-types">
      <Route index element={<CleaningTypeList />} />
      <Route path="create" element={<CleaningTypeCreate />} />
      <Route path="edit/:id" element={<CleaningTypeEdit />} />
    </Route>
  ),
}
