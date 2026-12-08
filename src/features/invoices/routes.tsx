import { FileTextOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { InvoiceList } from '@/features/invoices/pages/InvoiceList'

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
    </Route>
  ),
}
