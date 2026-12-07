import { useMemo, useState } from 'react'
import { DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { Space, Table, Typography } from 'antd'
import type { CompanyListRow } from '@/types/db'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { AddressLink } from '@/shared/maps/AddressLink'
import { ContactMethods } from '@/shared/contact/ContactMethods'
import {
  buildCompanyTree,
  parentIds,
  type CompanyNode,
} from '@/features/companies/utils/companyTree'
import { billingAddressSummary } from '@/features/companies/utils/billingAddress'

const NOT_SET = <Typography.Text type="secondary">Not set</Typography.Text>

// Every company is loaded, and the subcontractors are nested under the company they work for.
// Parents start expanded. Only the collapsed ones are remembered, so a parent that appears later
// (data arriving, a new subcontractor) is expanded too, and a collapse survives a refetch.
// Each company comes with its billing details (one row per company), shown in their own columns.
export function CompanyList() {
  const { tableProps } = useTable<CompanyListRow>({
    syncWithLocation: true,
    pagination: { mode: 'off' },
    sorters: { initial: [{ field: 'name', order: 'asc' }] },
    meta: { select: '*, company_billing_details(*)' },
  })
  const tree = useMemo(() => buildCompanyTree(tableProps.dataSource ?? []), [tableProps.dataSource])
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const expandedRowKeys = parentIds(tree).filter((id) => !collapsed.has(id))

  const onExpand = (expanded: boolean, record: CompanyNode) => {
    setCollapsed((current) => {
      const next = new Set(current)
      if (expanded) next.delete(record.id)
      else next.add(record.id)
      return next
    })
  }

  return (
    <List>
      <Table<CompanyNode>
        {...tableProps}
        dataSource={tree}
        size="small"
        rowKey="id"
        expandable={{ expandedRowKeys, onExpand }}
      >
        <Table.Column<CompanyNode>
          dataIndex="name"
          title="Name"
          sorter
          render={(_, record) => <CompanyTag company={record} />}
        />
        <Table.Column<CompanyNode>
          key="subcontractor"
          title="Subcontractor"
          render={(_, record) => (record.works_for_company_id ? 'Yes' : 'No')}
        />
        <Table.Column<CompanyNode>
          key="email"
          title="Email"
          render={(_, record) => record.email ?? NOT_SET}
        />
        <Table.Column<CompanyNode>
          key="invoice_email"
          title="Invoice"
          render={(_, record) => record.company_billing_details?.invoice_email ?? NOT_SET}
        />
        <Table.Column<CompanyNode>
          key="address"
          title="Address"
          render={(_, record) => (
            <AddressLink address={billingAddressSummary(record.company_billing_details)} />
          )}
        />
        <Table.Column<CompanyNode>
          key="contact"
          title="Contact"
          render={(_, record) => <ContactMethods methods={record} />}
        />
        <Table.Column<CompanyNode>
          key="gst_percent"
          title="GST Percent"
          render={(_, record) => {
            const gst = record.company_billing_details?.gst_percent
            return gst == null ? NOT_SET : `${String(gst)}%`
          }}
        />
        <Table.Column<CompanyNode>
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" recordItemId={record.id} />
              <DeleteButton hideText size="small" recordItemId={record.id} />
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
