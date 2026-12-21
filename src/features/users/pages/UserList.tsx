import { EditButton, List, useTable } from '@refinedev/antd'
import { Space, Table, Tag, Typography } from 'antd'
import { SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'
import { CompanyTag } from '@/shared/company/CompanyTag'
import type { UserRow } from '@/types/db'

export function UserList() {
  const { tableProps } = useTable<UserRow>({
    resource: 'profiles',
    syncWithLocation: true,
    meta: { select: '*, roles(name), companies(name, color_motif)' },
    sorters: { initial: [{ field: 'created_at', order: 'asc' }] },
  })

  return (
    <List canCreate={false}>
      <Table {...tableProps} size="small" rowKey="id">
        <Table.Column<UserRow>
          dataIndex="display_name"
          title="Display name"
          render={(value: string) => (value === '' ? '(none)' : value)}
        />
        <Table.Column<UserRow>
          title="Role"
          render={(_, record) => (
            <Tag color={record.role_id === SUPER_ADMIN_ROLE_ID ? 'red' : 'default'}>
              {record.role_id === null ? 'No role' : (record.roles?.name ?? 'Unknown')}
            </Tag>
          )}
        />
        <Table.Column<UserRow>
          title="Company"
          render={(_, record) =>
            record.companies ? (
              <CompanyTag company={record.companies} />
            ) : (
              <Typography.Text type="secondary">None</Typography.Text>
            )
          }
        />
        <Table.Column<UserRow>
          dataIndex="created_at"
          title="Created"
          render={(value: string) => new Date(value).toLocaleString()}
          sorter
        />
        <Table.Column<UserRow>
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" recordItemId={record.id} />
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
