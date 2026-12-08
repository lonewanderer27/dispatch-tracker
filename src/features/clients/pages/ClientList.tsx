import { useEffect, useState } from 'react'
import { EditButton, List } from '@refinedev/antd'
import { Alert, Button, Empty, Input, Space, Table, type TableProps } from 'antd'
import type { ClientListRow } from '@/types/db'
import { DeleteClientButton } from '@/features/clients/components/DeleteClientButton'
import { ClientContactDetails } from '@/features/clients/components/ClientContactDetails'
import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
import { useClients } from '@/features/clients/hooks/useClients'
import { useClientUrlQuery } from '@/features/clients/hooks/useClientUrlQuery'
import {
  CLIENT_PAGE_SIZES,
  DEFAULT_CLIENT_QUERY,
  type ClientSortKey,
} from '@/features/clients/utils/clientQuery'
import { CompanyTag } from '@/shared/company/CompanyTag'

function isSortKey(key: unknown): key is ClientSortKey {
  return key === 'name' || key === 'company'
}

/**
 * The Clients list. The page of clients, their total, the search, the sort and the page come from
 * get_clients, so the list stays fast with many clients. Search, sort and page live in the URL.
 * A link from the cleaning jobs list (`?q=<client>`) opens it searched for that client.
 */
export function ClientList() {
  const [query, setQuery] = useClientUrlQuery()
  const { data, isFetching, error } = useClients(query)
  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  // The properties of the clients on this page, in one call.
  const { properties, isLoaded: propertiesLoaded } = useClientProperties(rows.map((row) => row.id))

  // Text in the search box. It is applied on Enter or when cleared, and follows the URL when that changes.
  const [searchText, setSearchText] = useState(query.search)
  const [shownSearch, setShownSearch] = useState(query.search)
  if (shownSearch !== query.search) {
    setShownSearch(query.search)
    setSearchText(query.search)
  }

  // Deleting the last client on the last page leaves that page empty: go to the last page that has rows.
  const lastPage = Math.max(1, Math.ceil(total / query.pageSize))
  useEffect(() => {
    if (!isFetching && data && rows.length === 0 && query.page > lastPage) {
      setQuery({ ...query, page: lastPage })
    }
    // Runs when the page result changes; the query is read from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, isFetching, lastPage])

  const handleChange: TableProps<ClientListRow>['onChange'] = (
    pagination,
    _filters,
    sorter,
    extra,
  ) => {
    if (extra.action === 'sort') {
      const single = Array.isArray(sorter) ? sorter[0] : sorter
      if (single?.order && isSortKey(single.columnKey)) {
        setQuery({
          ...query,
          sortBy: single.columnKey,
          sortDir: single.order === 'ascend' ? 'asc' : 'desc',
          page: 1,
        })
      } else {
        // Sorting was cleared: back to the default order.
        setQuery({
          ...query,
          sortBy: DEFAULT_CLIENT_QUERY.sortBy,
          sortDir: DEFAULT_CLIENT_QUERY.sortDir,
          page: 1,
        })
      }
      return
    }
    setQuery({
      ...query,
      page: pagination.current ?? 1,
      pageSize: pagination.pageSize ?? DEFAULT_CLIENT_QUERY.pageSize,
    })
  }

  const applySearch = (text: string) => {
    setQuery({ ...query, search: text.trim(), page: 1 })
  }

  const sortOrderFor = (key: ClientSortKey): 'ascend' | 'descend' | null =>
    query.sortBy === key ? (query.sortDir === 'asc' ? 'ascend' : 'descend') : null

  // With a search on, an empty table says what it searched for and offers to clear it.
  const tableLocale =
    query.search.trim() === ''
      ? undefined
      : {
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={`No clients match "${query.search.trim()}"`}
            >
              <Button
                onClick={() => {
                  applySearch('')
                }}
              >
                Clear search
              </Button>
            </Empty>
          ),
        }

  return (
    <List>
      <Input
        allowClear
        aria-label="Search clients or contacts"
        placeholder="Search clients or contacts"
        value={searchText}
        onChange={(event) => {
          setSearchText(event.target.value)
          // Emptying the box (the clear button or backspace) shows every client again without Enter.
          if (event.target.value === '') applySearch('')
        }}
        onPressEnter={() => {
          applySearch(searchText)
        }}
        style={{ marginBottom: 16, width: 320 }}
      />
      {error ? (
        <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
      ) : null}
      <Table<ClientListRow>
        size="small"
        rowKey="id"
        dataSource={rows}
        loading={isFetching}
        onChange={handleChange}
        locale={tableLocale}
        pagination={{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: [...CLIENT_PAGE_SIZES],
        }}
      >
        <Table.Column<ClientListRow>
          key="name"
          dataIndex="name"
          title="Name"
          sorter
          sortOrder={sortOrderFor('name')}
        />
        <Table.Column<ClientListRow>
          key="company"
          title="Company"
          sorter
          sortOrder={sortOrderFor('company')}
          render={(_, record) => <CompanyTag company={record.companies} />}
        />
        <Table.Column<ClientListRow>
          key="contact"
          title="Contact"
          render={(_, record) => (
            <ClientContactDetails clientName={record.name} contacts={record.contacts} />
          )}
        />
        <Table.Column<ClientListRow>
          key="properties"
          title="Properties"
          render={(_, record) => (
            <ClientPropertyAddresses
              properties={properties.filter((property) => property.client_id === record.id)}
              isLoaded={propertiesLoaded}
            />
          )}
        />
        <Table.Column<ClientListRow>
          key="preferred_cleaners"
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
          key="actions"
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" recordItemId={record.id} />
              <DeleteClientButton clientId={record.id} />
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
