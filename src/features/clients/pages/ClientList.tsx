import { DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import type { HttpError } from '@refinedev/core'
import { Space, Table } from 'antd'
import type { ClientListRow } from '@/types/db'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, type SearchValues } from '@/shared/search/searchFilters'

export function ClientList() {
  const { tableProps, searchFormProps, filters } = useTable<ClientListRow, HttpError, SearchValues>(
    {
      syncWithLocation: true,
      // A new search replaces the old one, so an empty search clears the filter.
      filters: { defaultBehavior: 'replace' },
      onSearch: (values: SearchValues) => searchFilters(values.q, ['name']),
      meta: {
        select:
          '*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name))',
      },
      sorters: { initial: [{ field: 'name', order: 'asc' }] },
    },
  )

  return (
    <List>
      <SearchBar formProps={searchFormProps} filters={filters} placeholder="Search clients" />
      <Table {...tableProps} size="small" rowKey="id">
        <Table.Column<ClientListRow> dataIndex="name" title="Name" sorter />
        <Table.Column<ClientListRow>
          title="Company"
          render={(_, record) => <CompanyTag company={record.companies} />}
        />
        <Table.Column<ClientListRow>
          title="Preferred cleaners"
          render={(_, record) => (
            <PreferredCleanerTags
              cleaners={record.preferred_cleaners.flatMap((link) =>
                link.cleaners ? [link.cleaners] : [],
              )}
            />
          )}
        />
        <Table.Column<ClientListRow>
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" recordItemId={record.id} />
              <DeleteButton
                hideText
                size="small"
                recordItemId={record.id}
                confirmTitle="Delete this client? Its contacts are deleted too."
              />
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
