import { useMemo, useState } from 'react'
import { DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { Space, Table } from 'antd'
import type { Company } from '@/types/db'
import { CompanyTag } from '@/shared/company/CompanyTag'
import {
  buildCompanyTree,
  parentIds,
  type CompanyNode,
} from '@/features/companies/utils/companyTree'

// Every company is loaded, and the subcontractors are nested under the company they work for.
// Parents start expanded. Only the collapsed ones are remembered, so a parent that appears later
// (data arriving, a new subcontractor) is expanded too, and a collapse survives a refetch.
export function CompanyList() {
  const { tableProps } = useTable<Company>({
    syncWithLocation: true,
    pagination: { mode: 'off' },
    sorters: { initial: [{ field: 'name', order: 'asc' }] },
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
