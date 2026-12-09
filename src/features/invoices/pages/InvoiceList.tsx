import { useEffect, useState } from 'react'
import { List } from '@refinedev/antd'
import { Alert, Button, Empty, Flex, Input, Select, Switch, Table, type TableProps } from 'antd'
import type { InvoiceListRow } from '@/features/invoices/api/fetchInvoices'
import { BillToKind } from '@/features/invoices/components/BillToKind'
import { BillToName } from '@/features/invoices/components/BillToName'
import { InvoiceActions } from '@/features/invoices/components/InvoiceActions'
import { InvoiceStatusTag } from '@/features/invoices/components/InvoiceStatusTag'
import { useInvoices } from '@/features/invoices/hooks/useInvoices'
import { useInvoiceUrlQuery } from '@/features/invoices/hooks/useInvoiceUrlQuery'
import { formatCad, formatInvoiceDate } from '@/features/invoices/utils/invoiceFormat'
import {
  DEFAULT_INVOICE_QUERY,
  INVOICE_PAGE_SIZES,
  INVOICE_SORT_KEYS,
  type InvoiceSortKey,
} from '@/features/invoices/utils/invoiceQuery'
import { INVOICE_STATUSES, VOID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'

const STATUS_OPTIONS = INVOICE_STATUSES.map((status) => ({ value: status.id, label: status.name }))

function isSortKey(key: unknown): key is InvoiceSortKey {
  return INVOICE_SORT_KEYS.some((sortKey) => sortKey === key)
}

/**
 * The Invoices list. The page, its total, the search, the status filter and the sort come from
 * get_invoices. Search, statuses, "Show voided", sort and page live in the URL (0014). Voided
 * invoices are hidden until "Show voided" is on, and then shown muted.
 */
export function InvoiceList() {
  const [query, setQuery] = useInvoiceUrlQuery()
  const { data, isFetching, error } = useInvoices(query)
  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  // Text in the search box. It is applied on Enter or when cleared, and follows the URL when that changes.
  const [searchText, setSearchText] = useState(query.search)
  const [shownSearch, setShownSearch] = useState(query.search)
  if (shownSearch !== query.search) {
    setShownSearch(query.search)
    setSearchText(query.search)
  }

  // A page past the end (after a filter or a void) goes to the last page that has rows.
  const lastPage = Math.max(1, Math.ceil(total / query.pageSize))
  useEffect(() => {
    if (!isFetching && data && rows.length === 0 && query.page > lastPage) {
      setQuery({ ...query, page: lastPage })
    }
    // Runs when the page result changes; the query is read from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, isFetching, lastPage])

  const handleChange: TableProps<InvoiceListRow>['onChange'] = (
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
        // Sorting was cleared: back to the default order (newest first).
        setQuery({
          ...query,
          sortBy: DEFAULT_INVOICE_QUERY.sortBy,
          sortDir: DEFAULT_INVOICE_QUERY.sortDir,
          page: 1,
        })
      }
      return
    }
    setQuery({
      ...query,
      page: pagination.current ?? 1,
      pageSize: pagination.pageSize ?? DEFAULT_INVOICE_QUERY.pageSize,
    })
  }

  const sortOrderFor = (key: InvoiceSortKey): 'ascend' | 'descend' | null =>
    query.sortBy === key ? (query.sortDir === 'asc' ? 'ascend' : 'descend') : null

  const hasFilters = query.search.trim() !== '' || query.statusIds.length > 0
  const emptyText = hasFilters ? (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No invoices match these filters">
      <Button
        onClick={() => {
          setQuery({ ...query, search: '', statusIds: [], page: 1 })
        }}
      >
        Clear filters
      </Button>
    </Empty>
  ) : (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No invoices yet" />
  )

  return (
    <List createButtonProps={{ accessControl: { enabled: true, hideIfUnauthorized: true } }}>
      <Flex gap={8} wrap align="center" style={{ marginBottom: 16 }}>
        <Input
          allowClear
          aria-label="Search invoices"
          placeholder="Search by number or bill-to name"
          value={searchText}
          onChange={(event) => {
            setSearchText(event.target.value)
            if (event.target.value === '') setQuery({ ...query, search: '', page: 1 })
          }}
          onPressEnter={() => {
            setQuery({ ...query, search: searchText.trim(), page: 1 })
          }}
          style={{ width: 320 }}
        />
        <Select
          aria-label="Status"
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          placeholder="Any status"
          style={{ minWidth: 200 }}
          options={STATUS_OPTIONS}
          value={query.statusIds}
          onChange={(statusIds: string[]) => {
            setQuery({ ...query, statusIds, page: 1 })
          }}
        />
        <Flex gap={8} align="center">
          <Switch
            id="invoices-show-void"
            size="small"
            checked={query.showVoid}
            onChange={(showVoid) => {
              setQuery({ ...query, showVoid, page: 1 })
            }}
          />
          <label htmlFor="invoices-show-void">Show voided</label>
        </Flex>
      </Flex>
      {error ? (
        <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
      ) : null}
      <Table<InvoiceListRow>
        size="small"
        rowKey="id"
        scroll={{ x: 'max-content' }}
        dataSource={rows}
        loading={isFetching}
        onChange={handleChange}
        locale={{ emptyText }}
        onRow={(record) =>
          record.status_id === VOID_STATUS_ID ? { style: { opacity: 0.55 } } : {}
        }
        pagination={{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: [...INVOICE_PAGE_SIZES],
        }}
      >
        <Table.Column<InvoiceListRow>
          key="number"
          dataIndex="invoice_number"
          title="ID"
          sorter
          sortOrder={sortOrderFor('number')}
        />
        <Table.Column<InvoiceListRow>
          key="date"
          title="Date"
          sorter
          sortOrder={sortOrderFor('date')}
          render={(_, record) => formatInvoiceDate(record.invoice_date)}
        />
        <Table.Column<InvoiceListRow>
          key="client"
          title="Client"
          sorter
          sortOrder={sortOrderFor('client')}
          render={(_, record) => <BillToName name={record.bill_to_name} />}
        />
        <Table.Column<InvoiceListRow>
          key="clientType"
          title="Client Type"
          render={(_, record) => (
            <BillToKind kind={record.bill_to_kind === 'client' ? 'client' : 'company'} />
          )}
        />
        <Table.Column<InvoiceListRow>
          key="total"
          title="Total"
          align="right"
          sorter
          sortOrder={sortOrderFor('total')}
          render={(_, record) => formatCad(record.total)}
        />
        <Table.Column<InvoiceListRow>
          key="status"
          title="Status"
          sorter
          sortOrder={sortOrderFor('status')}
          render={(_, record) => <InvoiceStatusTag statusId={record.status_id} />}
        />
        <Table.Column<InvoiceListRow>
          key="actions"
          title="Actions"
          render={(_, record) => (
            <InvoiceActions
              invoice={{
                id: record.id,
                invoice_number: record.invoice_number,
                status_id: record.status_id,
              }}
            />
          )}
        />
      </Table>
    </List>
  )
}
