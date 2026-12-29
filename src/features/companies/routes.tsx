import { lazy } from 'react'
import { ShopOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const CompanyList = lazy(() =>
  import('@/features/companies/pages/CompanyList').then((m) => ({ default: m.CompanyList })),
)
const CompanyCreate = lazy(() =>
  import('@/features/companies/pages/CompanyCreate').then((m) => ({ default: m.CompanyCreate })),
)
const CompanyEdit = lazy(() =>
  import('@/features/companies/pages/CompanyEdit').then((m) => ({ default: m.CompanyEdit })),
)

export const companiesFeature: FeatureModule = {
  resource: {
    name: 'companies',
    list: '/companies',
    create: '/companies/create',
    edit: '/companies/edit/:id',
    meta: { label: 'Companies', icon: <ShopOutlined /> },
  },
  routes: (
    <Route path="/companies">
      <Route index element={<CompanyList />} />
      <Route
        path="create"
        element={
          <CanAccess
            resource="companies"
            action="create"
            fallback={<Navigate to="/companies" replace />}
          >
            <CompanyCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="companies"
            action="edit"
            fallback={<Navigate to="/companies" replace />}
          >
            <CompanyEdit />
          </CanAccess>
        }
      />
    </Route>
  ),
}
