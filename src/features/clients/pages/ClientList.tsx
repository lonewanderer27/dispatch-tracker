import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FileTextOutlined } from '@ant-design/icons'
import { EditButton, List } from '@refinedev/antd'
import { useCan, useList } from '@refinedev/core'
import { Alert, App, Button, Empty, Flex, Input, Select, Space, Table, type TableProps } from 'antd'
import { useNavigate } from 'react-router'
import type { ClientListRow, Company } from '@/types/db'
import { fetchDoneJobsForClient } from '@/features/clients/api/fetchDoneJobsForClient'
import { ClientDoneJobsModal } from '@/features/clients/components/ClientDoneJobsModal'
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
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import {
  fetchInvoicesForCleaningJobs,
  type ExistingJobInvoice,
} from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import {
  buildCreateInvoiceUrlForClient,
  buildCreateInvoiceUrlFromJobs,
  buildInvoiceJobLabels,
  type InvoiceJobPrefillSource,
} from '@/shared/invoice-prefill/invoicePrefill'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

/** Room under the table for the search box, the pagination and the page padding. */
const TABLE_CHROME_PX = 148
/** The table never gets shorter than this, however small the window is. */
const MIN_TABLE_PX = 240

function isSortKey(key: unknown): key is ClientSortKey {
  return key === 'name' || key === 'company'
}

/**
 * The Clients list. The page of clients, their total, the search, the sort and the page come from
 * get_clients, so the list stays fast with many clients. Search, sort and page live in the URL.
 * A link from the cleaning jobs list (`?q=<client>`) opens it searched for that client.
 */
export function ClientList() {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const { timeZone } = usePreferredTimeZone()
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const invoiceCheck = useInvoiceCreationCheck()
  const jobPrefillOptions = useJobInvoicePrefillOptions()
  const [invoicingClientId, setInvoicingClientId] = useState<string | null>(null)
  const [pickerState, setPickerState] = useState<{
    client: ClientListRow
    jobs: InvoiceJobPrefillSource[]
    existingInvoices: ExistingJobInvoice[]
  } | null>(null)
  const [query, setQuery] = useClientUrlQuery()
  // The table scrolls inside the window: its body is as tall as the room left below its top edge.
  const rootRef = useRef<HTMLDivElement>(null)
  const tableRef = useRef<HTMLDivElement>(null)
  const [tableHeight, setTableHeight] = useState<number>()
  useLayoutEffect(() => {
    const update = () => {
      const top = tableRef.current?.getBoundingClientRect().top ?? 0
      setTableHeight(Math.max(MIN_TABLE_PX, Math.floor(window.innerHeight - top - TABLE_CHROME_PX)))
    }
    update()
    // The search box and the page's header can change this block's height, so it is watched too.
    const observer = new ResizeObserver(update)
    if (rootRef.current) observer.observe(rootRef.current)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])
  const { data, isFetching, error } = useClients(query)
  const rows = data?.rows ?? []
  // The companies the list can be limited to. Loaded once (no paging), sorted by name.
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
  })
  const companyOptions = useMemo(
    () =>
      // The list is empty until the companies have loaded.
      ((companyRows.data as Company[] | undefined) ?? [])
        .map((company) => ({ value: company.id, label: company.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [companyRows.data],
  )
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

  const handleCreateInvoice = async (clientRow: ClientListRow) => {
    if (invoicingClientId !== null || invoiceCheck.isChecking) return
    setInvoicingClientId(clientRow.id)
    try {
      const doneJobs = await fetchDoneJobsForClient(supabase, clientRow.id, clientRow.company_id)
      if (doneJobs.length === 0) {
        void navigate(
          buildCreateInvoiceUrlForClient(clientRow.id, clientRow.company_id, jobPrefillOptions),
        )
        return
      }
      const existingInvoices = await fetchInvoicesForCleaningJobs(
        supabase,
        doneJobs.map((job) => job.id),
      )
      setPickerState({ client: clientRow, jobs: doneJobs, existingInvoices })
    } catch (err) {
      const text =
        err instanceof Error && err.message !== ''
          ? err.message
          : 'Could not load cleaning jobs for client'
      void message.error(text)
    } finally {
      setInvoicingClientId(null)
    }
  }

  const sortOrderFor = (key: ClientSortKey): 'ascend' | 'descend' | null =>
    query.sortBy === key ? (query.sortDir === 'asc' ? 'ascend' : 'descend') : null

  // With a search on, an empty table says what it searched for and offers to clear it.
  const hasFilters = query.search.trim() !== '' || query.companyIds.length > 0
  const tableLocale = hasFilters
    ? {
        emptyText: (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              query.search.trim() === ''
                ? 'No clients match these companies'
                : `No clients match "${query.search.trim()}"`
            }
          >
            <Button
              onClick={() => {
                setQuery({ ...query, search: '', companyIds: [], page: 1 })
              }}
            >
              Clear filters
            </Button>
          </Empty>
        ),
      }
    : undefined

  return (
    <List>
      <div ref={rootRef}>
        <Flex gap={8} wrap style={{ marginBottom: 16 }}>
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
            style={{ width: 320 }}
          />
          <Select
            aria-label="Company"
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            maxTagCount="responsive"
            placeholder="Any company"
            style={{ minWidth: 240 }}
            options={companyOptions}
            value={query.companyIds}
            onChange={(companyIds: string[]) => {
              setQuery({ ...query, companyIds, page: 1 })
            }}
          />
        </Flex>
        {error ? (
          <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
        ) : null}
        <div ref={tableRef}>
          <Table<ClientListRow>
            size="small"
            rowKey="id"
            scroll={{ x: 'max-content', y: tableHeight }}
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
                  {canCreateInvoice?.can === true ? (
                    <Button
                      size="small"
                      icon={<FileTextOutlined />}
                      title="Create invoice"
                      aria-label={`Create invoice for ${record.name}`}
                      loading={invoicingClientId === record.id}
                      disabled={invoicingClientId !== null || invoiceCheck.isChecking}
                      onClick={() => {
                        void handleCreateInvoice(record)
                      }}
                    />
                  ) : null}
                  <DeleteClientButton clientId={record.id} />
                </Space>
              )}
            />
          </Table>
        </div>
      </div>
      <ClientDoneJobsModal
        open={pickerState !== null}
        clientName={pickerState?.client.name ?? ''}
        jobs={pickerState?.jobs ?? []}
        existingInvoices={pickerState?.existingInvoices ?? []}
        timeZone={timeZone}
        onClose={() => {
          setPickerState(null)
        }}
        onCreateBlank={() => {
          if (!pickerState) return
          const url = buildCreateInvoiceUrlForClient(
            pickerState.client.id,
            pickerState.client.company_id,
            jobPrefillOptions,
          )
          setPickerState(null)
          void navigate(url)
        }}
        onCreateForJobs={(selectedJobs) => {
          setPickerState(null)
          const selectedIds = selectedJobs.map((job) => job.id)
          const opts = { ...jobPrefillOptions, timeZone }
          void invoiceCheck.checkAndProceed({
            cleaningJobIds: selectedIds,
            createUrl: buildCreateInvoiceUrlFromJobs(selectedJobs, opts),
            buildUrlForJobIds: (ids) =>
              buildCreateInvoiceUrlFromJobs(
                selectedJobs.filter((job) => ids.includes(job.id)),
                opts,
              ),
            jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
          })
        }}
      />
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </List>
  )
}
