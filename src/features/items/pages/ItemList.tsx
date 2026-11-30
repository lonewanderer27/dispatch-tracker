import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import type { HttpError } from '@refinedev/core'
import { Space, Table } from 'antd'
import type { Item } from '@/types/db'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, type SearchValues } from '@/shared/search/searchFilters'

export function ItemList() {
  const { tableProps, searchFormProps, filters } = useTable<Item, HttpError, SearchValues>({
    syncWithLocation: true,
    // A new search replaces the old one, so an empty search clears the filter.
    filters: { defaultBehavior: 'replace' },
    onSearch: (values: SearchValues) => searchFilters(values.q, ['name', 'description']),
    sorters: { initial: [{ field: 'name', order: 'asc' }] },
  })

  return (
    <List headerButtons={() => <CreateButton />}>
      <SearchBar formProps={searchFormProps} filters={filters} placeholder="Search items" />
      <Table
        {...tableProps}
        rowKey="id"
        pagination={{
          ...tableProps.pagination,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50, 100],
        }}
      >
        <Table.Column<Item> dataIndex="name" title="Name" sorter />
        <Table.Column<Item> dataIndex="description" title="Description" />
        <Table.Column<Item>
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
