import { useEffect, useRef } from 'react'
import { EditButton, List, useTable } from '@refinedev/antd'
import type { HttpError } from '@refinedev/core'
import { Space, Table } from 'antd'
import { useSearchParams } from 'react-router'
import type { ClientListRow } from '@/types/db'
import { DeleteClientButton } from '@/features/clients/components/DeleteClientButton'
import { ClientContactDetails } from '@/features/clients/components/ClientContactDetails'
import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, searchText, type SearchValues } from '@/shared/search/searchFilters'

export function ClientList() {
  // A link from another list (a client's name in the cleaning jobs list) opens this list searched for it.
  const [searchParams, setSearchParams] = useSearchParams()
  const presetSearch = searchParams.get('q')
  const { tableProps, searchFormProps, filters } = useTable<ClientListRow, HttpError, SearchValues>(
    {
      syncWithLocation: true,
      // A new search replaces the old one, so an empty search clears the filter.
      filters: { defaultBehavior: 'replace' },
      onSearch: (values: SearchValues) => searchFilters(values.q, ['name', 'contact_search']),
      meta: {
        select:
          '*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), contacts(id, first_name, last_name, contact_no, messenger_link, whatsapp)',
      },
      sorters: { initial: [{ field: 'name', order: 'asc' }] },
    },
  )

  // The properties of the clients on this page, in one call.
  const clientIds = (tableProps.dataSource ?? []).map((row) => row.id)
  const { properties, isLoaded: propertiesLoaded } = useClientProperties(clientIds)

  // The preset text is applied once, when the page opens. Its `q` is then taken out of the URL, once
  // the list has the search in its filters (Refine writes the URL after the search runs), so a reload
  // does not bring it back over a search the user has since changed.
  const presetWords = (presetSearch ?? '')
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .join(' ')
  const presetPending = useRef(presetSearch !== null)
  useEffect(() => {
    if (presetSearch === null) return
    searchFormProps.form?.setFieldValue('q', presetWords)
    searchFormProps.form?.submit()
    // Runs once on open: a later change to the URL or the form must not be overwritten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!presetPending.current || searchText(filters) !== presetWords) return
    presetPending.current = false
    setSearchParams(
      (previous) => {
        previous.delete('q')
        return previous
      },
      { replace: true },
    )
  }, [filters, presetWords, setSearchParams])

  return (
    <List>
      <SearchBar
        formProps={searchFormProps}
        filters={filters}
        placeholder="Search clients or contacts"
      />
      <Table {...tableProps} size="small" rowKey="id">
        <Table.Column<ClientListRow> dataIndex="name" title="Name" sorter />
        <Table.Column<ClientListRow>
          title="Company"
          render={(_, record) => <CompanyTag company={record.companies} />}
        />
        <Table.Column<ClientListRow>
          title="Contact"
          render={(_, record) => (
            <ClientContactDetails clientName={record.name} contacts={record.contacts} />
          )}
        />
        <Table.Column<ClientListRow>
          title="Properties"
          render={(_, record) => (
            <ClientPropertyAddresses
              properties={properties.filter((property) => property.client_id === record.id)}
              isLoaded={propertiesLoaded}
            />
          )}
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
              <DeleteClientButton clientId={record.id} />
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
