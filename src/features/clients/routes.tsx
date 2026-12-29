import { lazy } from 'react'
import { SolutionOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const ClientList = lazy(() =>
  import('@/features/clients/pages/ClientList').then((m) => ({ default: m.ClientList })),
)
const ClientCreate = lazy(() =>
  import('@/features/clients/pages/ClientCreate').then((m) => ({ default: m.ClientCreate })),
)
const ClientEdit = lazy(() =>
  import('@/features/clients/pages/ClientEdit').then((m) => ({ default: m.ClientEdit })),
)
const ClientShow = lazy(() =>
  import('@/features/clients/pages/ClientShow').then((m) => ({ default: m.ClientShow })),
)

export const clientsFeature: FeatureModule = {
  resource: {
    name: 'clients',
    list: '/clients',
    create: '/clients/create',
    edit: '/clients/edit/:id',
    show: '/clients/show/:id',
    meta: { label: 'Clients', icon: <SolutionOutlined /> },
  },
  routes: (
    <Route path="/clients">
      <Route index element={<ClientList />} />
      <Route
        path="create"
        element={
          <CanAccess
            resource="clients"
            action="create"
            fallback={<Navigate to="/clients" replace />}
          >
            <ClientCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess resource="clients" action="edit" fallback={<Navigate to="/clients" replace />}>
            <ClientEdit />
          </CanAccess>
        }
      />
      {/* Any signed-in role may read a client; Edit and Create invoice are hidden for a User. */}
      <Route path="show/:id" element={<ClientShow />} />
    </Route>
  ),
}
