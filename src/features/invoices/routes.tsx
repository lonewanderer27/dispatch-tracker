import { lazy } from 'react'
import { FileTextOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const InvoiceCreate = lazy(() =>
  import('@/features/invoices/pages/InvoiceCreate').then((m) => ({ default: m.InvoiceCreate })),
)
const InvoiceEdit = lazy(() =>
  import('@/features/invoices/pages/InvoiceEdit').then((m) => ({ default: m.InvoiceEdit })),
)
const InvoiceList = lazy(() =>
  import('@/features/invoices/pages/InvoiceList').then((m) => ({ default: m.InvoiceList })),
)
const InvoiceShow = lazy(() =>
  import('@/features/invoices/pages/InvoiceShow').then((m) => ({ default: m.InvoiceShow })),
)

export const invoicesFeature: FeatureModule = {
  resource: {
    name: 'invoices',
    list: '/invoices',
    create: '/invoices/create',
    edit: '/invoices/edit/:id',
    show: '/invoices/show/:id',
    meta: { label: 'Invoices', icon: <FileTextOutlined /> },
  },
  routes: (
    <Route path="/invoices">
      <Route index element={<InvoiceList />} />
      {/* Any signed-in role may read an invoice; the status buttons are hidden for a User. */}
      <Route path="show/:id" element={<InvoiceShow />} />
      {/* Only an Admin or Super Admin may create an invoice; anyone else goes back to the list. */}
      <Route
        path="create"
        element={
          <CanAccess
            resource="invoices"
            action="create"
            fallback={<Navigate to="/invoices" replace />}
          >
            <InvoiceCreate />
          </CanAccess>
        }
      />
      {/* Only an Admin or Super Admin may edit a draft; anyone else goes back to the list. */}
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="invoices"
            action="edit"
            fallback={<Navigate to="/invoices" replace />}
          >
            <InvoiceEdit />
          </CanAccess>
        }
      />
    </Route>
  ),
}
