import { DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import type { HttpError } from '@refinedev/core'
import { Space, Table } from 'antd'
import type { ContactRow } from '@/types/db'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, type SearchValues } from '@/shared/search/searchFilters'

/** The first and last name, skipping a missing or blank last name. */
function fullName(contact: { first_name: string; last_name: string | null }): string {
  return [contact.first_name, contact.last_name]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(' ')
}

export function ContactList() {
  const { tableProps, searchFormProps, filters } = useTable<ContactRow, HttpError, SearchValues>({
    syncWithLocation: true,
    // A new search replaces the old one, so an empty search clears the filter.
    filters: { defaultBehavior: 'replace' },
    onSearch: (values: SearchValues) =>
      searchFilters(values.q, ['first_name', 'last_name', 'contact_no']),
    meta: { select: '*, clients(name)' },
    sorters: { initial: [{ field: 'last_name', order: 'asc' }] },
  })

  return (
    <List>
      <SearchBar formProps={searchFormProps} filters={filters} placeholder="Search contacts" />
      <Table {...tableProps} size="small" rowKey="id">
        <Table.Column<ContactRow> title="Name" render={(_, record) => fullName(record)} />
        <Table.Column<ContactRow> dataIndex="contact_no" title="Contact number" />
        <Table.Column<ContactRow> dataIndex="messenger_link" title="Messenger" />
        <Table.Column<ContactRow> dataIndex="whatsapp" title="WhatsApp" />
        <Table.Column<ContactRow>
          title="Client"
          render={(_, record) => record.clients?.name ?? 'Unknown'}
        />
        <Table.Column<ContactRow>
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
