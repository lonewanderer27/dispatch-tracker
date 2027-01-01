import { useEffect, useMemo, useState } from 'react'
import { List } from '@refinedev/antd'
import { useList } from '@refinedev/core'
import {
  Alert,
  Button,
  Empty,
  Flex,
  Input,
  Select,
  Switch,
  Table,
  Typography,
  type TableProps,
} from 'antd'
import type { InvoiceListRow } from '@/features/invoices/api/fetchInvoices'
import { BillToKind } from '@/features/invoices/components/BillToKind'
import { BillToName } from '@/features/invoices/components/BillToName'
import { InvoiceActions } from '@/features/invoices/components/InvoiceActions'
import { InvoiceJobLinks } from '@/features/invoices/components/InvoiceJobLinks'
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
import {
  INVOICE_STATUSES,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'
import { useClientFilterSelect } from '@/shared/client-select/useClientFilterSelect'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Company } from '@/types/db'

const STATUS_OPTIONS = INVOICE_STATUSES.map((status) => ({ value: status.id, label: status.name }))

function isSortKey(key: unknown): key is InvoiceSortKey {
  return INVOICE_SORT_KEYS.some((sortKey) => sortKey === key)
}

/**
 * The Invoices list. The page, its total, the search, the status filter and the sort come from
 * get_invoices. Search, statuses, "Show voided", sort and page live in the URL (0014). Voided
 * invoices are hidden until "Show voided" is on, and then shown muted. Bill From and a billed
 * company are pills in the company's colour; Cleaning Jobs links each job to its view page, and
 * the Bill From filter lives in the URL too (T3C-F81).
 */
export function InvoiceList() {
  const [query, setQuery] = useInvoiceUrlQuery()
  const { timeZone } = usePreferredTimeZone()
  // Companies stay small and are loaded once; clients use paginated server-side search.
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
  })
  const issuerOptions = useMemo(
    () =>
      ((companyRows.data as Company[] | undefined) ?? [])
        .map((company) => ({ value: company.id, label: company.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [companyRows.data],
  )
  const selectedClientIds = useMemo(() => {
    const companyIds = new Set(issuerOptions.map((option) => option.value))
    return query.billToIds.filter((id) => !companyIds.has(id))
  }, [issuerOptions, query.billToIds])
  const clientSelect = useClientFilterSelect(selectedClientIds, true)
  const billToOptions = useMemo(() => {
    const term = clientSelect.searchValue.trim().toLowerCase()
    const matchingCompanies =
      term === ''
        ? issuerOptions
        : issuerOptions.filter((company) => company.label.toLowerCase().includes(term))
    const selectedExtraCompanies = issuerOptions.filter(
      (company) =>
        query.billToIds.includes(company.value) &&
        !matchingCompanies.some((match) => match.value === company.value),
    )
    const companyGroup = [...matchingCompanies, ...selectedExtraCompanies]
    return [
      ...(companyGroup.length > 0 ? [{ label: 'Companies', options: companyGroup }] : []),
      ...(clientSelect.options.length > 0
        ? [{ label: 'Clients', options: clientSelect.options }]
        : []),
    ]
  }, [clientSelect.options, clientSelect.searchValue, issuerOptions, query.billToIds])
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

  const hasFilters =
    query.search.trim() !== '' ||
    query.statusIds.length > 0 ||
    query.issuerIds.length > 0 ||
    query.billToIds.length > 0
  const emptyText = hasFilters ? (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No invoices match these filters">
      <Button
        onClick={() => {
          setQuery({ ...query, search: '', statusIds: [], issuerIds: [], billToIds: [], page: 1 })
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
          placeholder="Search by number, bill-to or job client"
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
        <Select
          aria-label="Bill From"
          mode="multiple"
          allowClear
          showSearch
          optionFilterProp="label"
          maxTagCount="responsive"
          placeholder="Any issuer"
          style={{ minWidth: 200 }}
          options={issuerOptions}
          value={query.issuerIds}
          onChange={(issuerIds: string[]) => {
            setQuery({ ...query, issuerIds, page: 1 })
          }}
        />
        <Select
          aria-label="Billed To"
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          placeholder="Any recipient"
          style={{ minWidth: 200 }}
          {...clientSelect.selectProps}
          options={billToOptions}
          value={query.billToIds}
          onChange={(billToIds: string[]) => {
            clientSelect.rememberSelected(billToIds)
            setQuery({ ...query, billToIds, page: 1 })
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
          key="issuer"
          title="Bill From"
          sorter
          sortOrder={sortOrderFor('issuer')}
          render={(_, record) => (
            <CompanyTag
              company={{ name: record.issued_by_name, color_motif: record.issued_by_color }}
            />
          )}
        />
        <Table.Column<InvoiceListRow>
          key="client"
          title="Billed To"
          sorter
          sortOrder={sortOrderFor('client')}
          render={(_, record) =>
            record.bill_to_kind === 'company' ? (
              <CompanyTag
                company={{ name: record.bill_to_name, color_motif: record.bill_to_color }}
              />
            ) : (
              <BillToName name={record.bill_to_name} />
            )
          }
        />
        <Table.Column<InvoiceListRow>
          key="clientType"
          title="Client Type"
          render={(_, record) => (
            <BillToKind kind={record.bill_to_kind === 'client' ? 'client' : 'company'} />
          )}
        />
        <Table.Column<InvoiceListRow>
          key="cleaningJobs"
          title="Cleaning Jobs"
          render={(_, record) => (
            <InvoiceJobLinks
              invoiceId={record.id}
              jobs={record.linked_jobs}
              showClient={record.bill_to_kind === 'company'}
              timeZone={timeZone}
            />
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
          render={(_, record) => {
            const hasPartial =
              (record.status_id === SENT_STATUS_ID ||
                record.status_id === PARTIALLY_PAID_STATUS_ID) &&
              record.paid_amount > 0 &&
              record.paid_amount < record.total &&
              record.total > 0
            const percent = hasPartial
              ? Math.max(1, Math.min(99, Math.round((record.paid_amount / record.total) * 100)))
              : 0
            return (
              <Flex vertical gap={2} align="start">
                <InvoiceStatusTag statusId={record.status_id} />
                {hasPartial ? (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {`${String(percent)}% paid (${formatCad(record.paid_amount)})`}
                  </Typography.Text>
                ) : null}
              </Flex>
            )
          }}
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
                total: record.total,
                paid_amount: record.paid_amount,
              }}
            />
          )}
        />
      </Table>
    </List>
  )
}
