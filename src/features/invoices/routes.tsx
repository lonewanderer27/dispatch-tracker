import { FileTextOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { InvoiceCreate } from '@/features/invoices/pages/InvoiceCreate'
import { InvoiceEdit } from '@/features/invoices/pages/InvoiceEdit'
import { InvoiceList } from '@/features/invoices/pages/InvoiceList'
import { InvoiceShow } from '@/features/invoices/pages/InvoiceShow'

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
