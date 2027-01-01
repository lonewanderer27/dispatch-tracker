import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactElement,
} from 'react'
import { Link } from 'react-router'
import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, horizontalListSortingStrategy, SortableContext } from '@dnd-kit/sortable'
import { CalendarOutlined, FileTextOutlined, PlusOutlined } from '@ant-design/icons'
import { EditButton, List, ShowButton } from '@refinedev/antd'
import { useCan, useList } from '@refinedev/core'
import {
  Alert,
  Button,
  Empty,
  Flex,
  Rate,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  type TableProps,
} from 'antd'
import {
  DEFAULT_QUERY,
  EMPTY_FILTERS,
  hasActiveFilters,
  type CleaningJobFilters,
  type CleaningJobSortKey,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { firstName } from '@/features/cleaning-jobs/utils/cleanerName'
import { useColumnOrder } from '@/features/cleaning-jobs/hooks/useColumnOrder'
import { type ColumnKey } from '@/features/cleaning-jobs/utils/columnOrder'
import { SortableHeaderCell } from '@/features/cleaning-jobs/components/SortableHeaderCell'
import { CleaningJobCleaningTypesSelect } from '@/features/cleaning-jobs/components/CleaningJobCleaningTypesSelect'
import { useCleaningJobs } from '@/features/cleaning-jobs/hooks/useCleaningJobs'
import { useCleaningJobUrlQuery } from '@/features/cleaning-jobs/hooks/useCleaningJobUrlQuery'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import '@/features/cleaning-jobs/pages/CleaningJobList.css'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type {
  Cleaner,
  CleaningJobListRow,
  CleaningStatus,
  CleaningType,
  Company,
  CompanyCleaner,
  PreferredCleaner,
} from '@/types/db'
import { CleaningJobAssigneesSelect } from '@/features/cleaning-jobs/components/CleaningJobAssigneesSelect'
import { CleaningJobStatusSelect } from '@/features/cleaning-jobs/components/CleaningJobStatusSelect'
import { CleaningJobFilterBar } from '@/features/cleaning-jobs/components/CleaningJobFilterBar'
import { FeedbackModal } from '@/features/cleaning-jobs/components/FeedbackModal'
import { NotesModal } from '@/features/cleaning-jobs/components/NotesModal'
import { ExtendHoursModal } from '@/features/cleaning-jobs/components/ExtendHoursModal'
import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'
import {
  isJobCancelled,
  isJobInProgress,
} from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
import { formatHours } from '@/features/cleaning-jobs/utils/hoursFormat'
import { ContactMethods } from '@/shared/contact/ContactMethods'
import { notesPreview } from '@/features/cleaning-jobs/utils/notesPreview'
import { formatJobPaymentStatus } from '@/features/cleaning-jobs/utils/paymentStatus'
import { invoiceCreateUrl } from '@/features/cleaning-jobs/utils/invoiceCreateUrl'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import {
  invoiceStatus,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import { PostDoneChecksModal } from '@/shared/post-done-checks/PostDoneChecksModal'
import { usePostDoneChecks } from '@/shared/post-done-checks/usePostDoneChecks'
import { buildInvoiceJobLabels } from '@/shared/invoice-prefill/invoicePrefill'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { toColorMotif } from '@/shared/color-motif/colorMotif'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { AddressLink } from '@/shared/maps/AddressLink'
import { FitTags } from '@/shared/ui/FitTags'

interface LockedJobInvoice {
  id: string
  invoice_number: string
  status_id: string
  status_name: string
}

function lockedInvoiceFromJob(record: CleaningJobListRow): LockedJobInvoice | null {
  if (!record.payment_invoice_id || !record.payment_invoice_number) return null
  if (record.payment_status === 'paid') {
    return {
      id: record.payment_invoice_id,
      invoice_number: record.payment_invoice_number,
      status_id: PAID_STATUS_ID,
      status_name: 'Paid',
    }
  }
  if (record.payment_status === 'partial') {
    return {
      id: record.payment_invoice_id,
      invoice_number: record.payment_invoice_number,
      status_id: PARTIALLY_PAID_STATUS_ID,
      status_name: 'Partially Paid',
    }
  }
  if (record.payment_status === 'awaiting_payment') {
    return {
      id: record.payment_invoice_id,
      invoice_number: record.payment_invoice_number,
      status_id: SENT_STATUS_ID,
      status_name: 'Sent',
    }
  }
  return null
}
/** Room under the table for its header row, the pagination and the page padding. */
const TABLE_CHROME_PX = 96
/** The table never gets shorter than this, however small the window is. */
const MIN_TABLE_PX = 240
/** A finished job offers Invoice in place of Edit. The name is the status reference data's. */
const DONE_STATUS_NAME = 'Done'
const SORT_KEYS: readonly CleaningJobSortKey[] = [
  'schedule',
  'client',
  'status',
  'cleaning_type',
  'recurring_type',
  'payment_status',
  'rating',
  'hours',
  'total_rate',
]

/** The table's header component, the same object on every render (a new one would re-render the table). */
const TABLE_COMPONENTS = { header: { cell: SortableHeaderCell } }

/** Marks a column header as draggable, and tells the drag handler which column it is. */
const headerCell = (key: ColumnKey) => ({
  onHeaderCell: () => ({ 'data-key': key }) as HTMLAttributes<HTMLTableCellElement>,
})

function isSortKey(key: unknown): key is CleaningJobSortKey {
  return SORT_KEYS.some((sortKey) => sortKey === key)
}

export function CleaningJobList() {
  const { timeZone, isLoaded } = usePreferredTimeZone()
  const invoiceCheck = useInvoiceCreationCheck()
  const { runPostDoneChecks, modalProps: postDoneModalProps } = usePostDoneChecks(timeZone)
  const jobPrefillOptions = useJobInvoicePrefillOptions()
  // The filters, sort and page live in the URL (T3C-F38), so refresh, Back and shared links work.
  const [query, setQuery] = useCleaningJobUrlQuery()
  const [feedbackJob, setFeedbackJob] = useState<CleaningJobListRow | null>(null)
  const [notesJob, setNotesJob] = useState<CleaningJobListRow | null>(null)
  const [rescheduleJob, setRescheduleJob] = useState<CleaningJobListRow | null>(null)
  const [extendHoursJob, setExtendHoursJob] = useState<CleaningJobListRow | null>(null)
  const [selectedJobsMap, setSelectedJobsMap] = useState<Record<string, CleaningJobListRow>>({})
  const { data, isFetching, error } = useCleaningJobs(query, timeZone, isLoaded)
  // Only a user who may edit jobs gets the status dropdown; everyone else sees the colour tag.
  const { data: canEdit } = useCan({ resource: 'cleaning_jobs', action: 'edit' })
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const { data: canCreateFeedback } = useCan({ resource: 'cleaning_feedbacks', action: 'create' })
  // Only a user who may create invoices gets the Invoice action on a Done job.
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  // Only a user who may create hour extensions can click In Progress hours to extend.
  const { data: canExtendHours } = useCan({
    resource: 'cleaning_jobs_hour_durations',
    action: 'create',
  })
  const canEditJobs = canEdit?.can === true
  const { result: cleanerRows } = useList<Cleaner>({
    resource: 'cleaners',
    pagination: { mode: 'off' },
    meta: { select: 'id, first_name, middle_name, last_name' },
    liveMode: 'off',
    queryOptions: { enabled: canEditJobs },
  })
  const { result: companyCleanerRows } = useList<CompanyCleaner>({
    resource: 'company_cleaners',
    pagination: { mode: 'off' },
    meta: { select: 'company_id, cleaner_id' },
    liveMode: 'off',
    queryOptions: { enabled: canEditJobs },
  })
  // Each client's preferred cleaners for the current page only (avoids loading all rows past max_rows).
  const pageClientIds = useMemo(
    () => Array.from(new Set((data?.rows ?? []).map((row) => row.client_id))),
    [data?.rows],
  )
  const { result: preferredRows } = useList<PreferredCleaner>({
    resource: 'preferred_cleaners',
    pagination: { mode: 'off' },
    filters:
      pageClientIds.length > 0
        ? [{ field: 'client_id', operator: 'in', value: pageClientIds }]
        : [],
    meta: { select: 'client_id, cleaner_id' },
    liveMode: 'off',
    queryOptions: { enabled: canEditJobs && pageClientIds.length > 0 },
  })
  const preferredPairs = useMemo(
    () => new Set(preferredRows.data.map((link) => `${link.client_id}:${link.cleaner_id}`)),
    [preferredRows.data],
  )
  const cleanersByCompany = useMemo(() => {
    const byId = new Map(
      cleanerRows.data.map((cleaner) => [
        cleaner.id,
        {
          id: cleaner.id,
          name: [cleaner.first_name, cleaner.middle_name, cleaner.last_name]
            .filter(Boolean)
            .join(' '),
        },
      ]),
    )
    const grouped = new Map<string, { id: string; name: string }[]>()
    for (const link of companyCleanerRows.data) {
      const cleaner = byId.get(link.cleaner_id)
      if (!cleaner) continue
      const list = grouped.get(link.company_id) ?? []
      list.push(cleaner)
      grouped.set(link.company_id, list)
    }
    for (const list of grouped.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name))
    }
    return grouped
  }, [cleanerRows.data, companyCleanerRows.data])
  const { result: statusRows } = useList<CleaningStatus>({
    resource: 'cleaning_statuses',
    pagination: { mode: 'off' },
    meta: { select: 'id, name, color_motif, sort_order' },
    liveMode: 'off',
    queryOptions: { enabled: canEditJobs },
  })
  const statuses = useMemo(
    () => [...statusRows.data].sort((a, b) => a.sort_order - b.sort_order),
    [statusRows.data],
  )
  const { result: typeRows } = useList<CleaningType>({
    resource: 'cleaning_types',
    pagination: { mode: 'off' },
    meta: { select: 'id, name, color_motif' },
    liveMode: 'off',
    queryOptions: { enabled: canEditJobs },
  })
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
  })
  const cleaningTypes = useMemo(
    () => [...typeRows.data].sort((a, b) => a.name.localeCompare(b.name)),
    [typeRows.data],
  )
  const { order, setOrder } = useColumnOrder()
  // Columns are dragged by their headers; a short press still sorts, so a drag needs 5px of movement.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const handleColumnDrag = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = order.indexOf(active.id as ColumnKey)
    const to = order.indexOf(over.id as ColumnKey)
    setOrder(arrayMove(order, from, to))
  }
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
    // The filter panel opening or closing changes this block's height, so it is watched too.
    const observer = new ResizeObserver(update)
    if (rootRef.current) observer.observe(rootRef.current)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])

  const handleChange: TableProps<CleaningJobListRow>['onChange'] = (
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
          sortBy: DEFAULT_QUERY.sortBy,
          sortDir: DEFAULT_QUERY.sortDir,
          page: 1,
        })
      }
      return
    }
    setQuery({
      ...query,
      page: pagination.current ?? 1,
      pageSize: pagination.pageSize ?? DEFAULT_QUERY.pageSize,
    })
  }

  const setFilters = (filters: CleaningJobFilters) => {
    setQuery({ ...query, filters, page: 1 })
  }

  const selectedJobIds = Object.keys(selectedJobsMap)
  const selectedJobs = Object.values(selectedJobsMap)
  const firstSelected = selectedJobs[0]
  const selectedCompanyId = firstSelected?.company_id
  const sameCompany =
    selectedCompanyId !== undefined &&
    selectedJobs.every((item) => item.company_id === selectedCompanyId)
  const selectedCompany =
    selectedCompanyId !== undefined
      ? companyRows.data.find((company) => company.id === selectedCompanyId)
      : undefined
  const selectedTotal = selectedJobs.reduce((sum, item) => sum + item.total_rate, 0)
  const uniqueSelectedClients = new Set(selectedJobs.map((item) => item.client_id)).size
  const isParentCompanyOfUser =
    selectedCompanyId !== undefined &&
    jobPrefillOptions.worksForCompanyIds.includes(selectedCompanyId)
  const needsClientWarning = sameCompany && uniqueSelectedClients > 1 && !isParentCompanyOfUser
  const visibleDoneCompanies = new Set(
    (data?.rows ?? [])
      .filter((row) => row.status_name === DONE_STATUS_NAME)
      .map((row) => row.company_id),
  )

  const disabledReason = (record: CleaningJobListRow): string | null => {
    if (record.status_name !== DONE_STATUS_NAME) return 'Only Done jobs can be invoiced'
    const locked = lockedInvoiceFromJob(record)
    if (locked)
      return `Already on ${locked.status_name.toLowerCase()} invoice ${locked.invoice_number}`
    if (selectedCompanyId !== undefined && record.company_id !== selectedCompanyId) {
      return `Already selecting jobs for ${selectedCompany?.name ?? 'another company'}`
    }
    return null
  }

  const rowSelection: TableProps<CleaningJobListRow>['rowSelection'] =
    canCreateInvoice?.can === true
      ? {
          fixed: true,
          selectedRowKeys: selectedJobIds,
          preserveSelectedRowKeys: true,
          hideSelectAll: !selectedCompanyId && visibleDoneCompanies.size > 1,
          getCheckboxProps: (record) => ({
            disabled: disabledReason(record) !== null,
            'aria-label': `Select ${record.client_name} job`,
          }),
          renderCell: (_checked, record, _index, originNode) => {
            const reason = disabledReason(record)
            return reason ? <Tooltip title={reason}>{originNode}</Tooltip> : originNode
          },
          onChange: (keys, selectedRows) => {
            const keySet = new Set(keys.map(String))
            setSelectedJobsMap((prev) => {
              const next: Record<string, CleaningJobListRow> = {}
              for (const key of keySet) {
                const match = selectedRows.find((row) => row.id === key) ?? prev[key]
                if (match) next[key] = match
              }
              return next
            })
          },
        }
      : undefined

  // With filters on, an empty table offers to clear them; otherwise antd's default empty state.
  const tableLocale = hasActiveFilters(query.filters)
    ? {
        emptyText: (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              query.filters.search.trim() === ''
                ? 'No jobs match these filters'
                : `No jobs match "${query.filters.search.trim()}"`
            }
          >
            <Button
              onClick={() => {
                setFilters(EMPTY_FILTERS)
              }}
            >
              Clear filters
            </Button>
          </Empty>
        ),
      }
    : undefined

  // Each column is a keyed element, so the table can render them in the saved order. A header
  // carries its key (data-key) so it can be dragged; Actions is fixed last and cannot move.
  const columns = useMemo((): Record<ColumnKey | 'actions', ReactElement> => {
    const sortOrderFor = (key: CleaningJobSortKey) =>
      query.sortBy === key ? (query.sortDir === 'asc' ? 'ascend' : 'descend') : null
    return {
      assignee: (
        <Table.Column<CleaningJobListRow>
          key="assignee"
          title="Assignee"
          width={180}
          {...headerCell('assignee')}
          render={(_, record) => {
            const content =
              record.cleaners.length === 0 ? (
                <Typography.Text type="secondary">Unassigned</Typography.Text>
              ) : (
                <FitTags
                  tags={record.cleaners.map((cleaner) => ({
                    id: cleaner.cleaner_id,
                    label: firstName(cleaner.full_name),
                    title: cleaner.full_name,
                  }))}
                />
              )
            const companyCleaners = cleanersByCompany.get(record.company_id) ?? []
            const companyCleanerIds = new Set(companyCleaners.map((cleaner) => cleaner.id))
            const keptOutsideCompany = record.cleaners
              .filter((assigned) => !companyCleanerIds.has(assigned.cleaner_id))
              .map((assigned) => ({ id: assigned.cleaner_id, name: assigned.full_name }))
            const combined =
              keptOutsideCompany.length === 0
                ? companyCleaners
                : [...companyCleaners, ...keptOutsideCompany].sort((a, b) =>
                    a.name.localeCompare(b.name),
                  )
            return canEdit?.can === true && !isJobCancelled(record) ? (
              <CleaningJobAssigneesSelect
                jobId={record.id}
                clientId={record.client_id}
                clientName={record.client_name}
                assigned={record.cleaners.map((cleaner) => ({
                  id: cleaner.cleaner_id,
                  name: cleaner.full_name,
                }))}
                cleaners={combined
                  .map((cleaner) => ({
                    ...cleaner,
                    preferred: preferredPairs.has(`${record.client_id}:${cleaner.id}`),
                  }))
                  // The client's preferred cleaners come first; each group keeps the name order.
                  .sort((a, b) => (b.preferred ? 1 : 0) - (a.preferred ? 1 : 0))}
              >
                {content}
              </CleaningJobAssigneesSelect>
            ) : (
              content
            )
          }}
        />
      ),
      company: (
        <Table.Column<CleaningJobListRow>
          key="company"
          title="Company"
          {...headerCell('company')}
          render={(_, record) => (
            <CompanyTag
              company={{ name: record.company_name, color_motif: record.company_color }}
            />
          )}
        />
      ),
      status: (
        <Table.Column<CleaningJobListRow>
          key="status"
          title="Status"
          sorter
          sortOrder={sortOrderFor('status')}
          {...headerCell('status')}
          render={(_, record) =>
            canEdit?.can === true && !isJobCancelled(record) ? (
              <CleaningJobStatusSelect
                jobId={record.id}
                clientName={record.client_name}
                statusId={record.status_id}
                statusName={record.status_name}
                statusColor={record.status_color}
                statuses={statuses}
                schedule={record.schedule}
                timeZone={timeZone}
                onMarkedDone={(doneJobId) => {
                  void runPostDoneChecks(doneJobId)
                }}
              />
            ) : isJobCancelled(record) && record.cancellation_reason ? (
              <Tooltip title={`Reason: ${record.cancellation_reason}`}>
                <span>
                  <ColorMotifTag motif={record.status_color}>{record.status_name}</ColorMotifTag>
                </span>
              </Tooltip>
            ) : (
              <ColorMotifTag motif={record.status_color}>{record.status_name}</ColorMotifTag>
            )
          }
        />
      ),
      schedule: (
        <Table.Column<CleaningJobListRow>
          key="schedule"
          title="Scheduled Date"
          dataIndex="schedule"
          sorter
          // The list starts newest first, so a click must go to oldest first, and switching to this
          // column from another one starts newest first. The default order of the cycle is ascending.
          sortDirections={['descend', 'ascend']}
          sortOrder={sortOrderFor('schedule')}
          {...headerCell('schedule')}
          render={(value: string) => formatSchedule(value, timeZone)}
        />
      ),
      client: (
        <Table.Column<CleaningJobListRow>
          key="client"
          title="Client Name"
          dataIndex="client_name"
          sorter
          sortOrder={sortOrderFor('client')}
          {...headerCell('client')}
          render={(value: string, record) => (
            <Link to={`/clients/show/${record.client_id}`}>{value}</Link>
          )}
        />
      ),
      contact: (
        <Table.Column<CleaningJobListRow>
          key="contact"
          title="Contact"
          width={220}
          {...headerCell('contact')}
          render={(_, record) => <ContactMethods methods={record} />}
        />
      ),
      address: (
        <Table.Column<CleaningJobListRow>
          key="address"
          title="Address"
          dataIndex="address"
          {...headerCell('address')}
          render={(value: string | null) => <AddressLink address={value} />}
        />
      ),
      cleaning_type: (
        <Table.Column<CleaningJobListRow>
          key="cleaning_type"
          title="Cleaning Type"
          sorter
          sortOrder={sortOrderFor('cleaning_type')}
          {...headerCell('cleaning_type')}
          render={(_, record) => {
            const content = (
              <Space wrap>
                {record.cleaning_types.map((type) => (
                  <ColorMotifTag key={type.id} motif={type.color}>
                    {type.name}
                  </ColorMotifTag>
                ))}
              </Space>
            )
            return canEdit?.can === true && !isJobCancelled(record) ? (
              <CleaningJobCleaningTypesSelect
                jobId={record.id}
                clientName={record.client_name}
                assignedIds={record.cleaning_types.map((type) => type.id)}
                types={cleaningTypes.map((type) => ({
                  id: type.id,
                  name: type.name,
                  color_motif: type.color_motif,
                }))}
              >
                {content}
              </CleaningJobCleaningTypesSelect>
            ) : (
              content
            )
          }}
        />
      ),
      recurring_type: (
        <Table.Column<CleaningJobListRow>
          key="recurring_type"
          title="Recurring"
          sorter
          sortOrder={sortOrderFor('recurring_type')}
          {...headerCell('recurring_type')}
          render={(_, record) =>
            record.recurring_type_name ? (
              <ColorMotifTag motif={record.recurring_type_color}>
                {record.recurring_type_name}
              </ColorMotifTag>
            ) : (
              <ColorMotifTag motif="default">One-Time</ColorMotifTag>
            )
          }
        />
      ),
      pets: (
        <Table.Column<CleaningJobListRow>
          key="pets"
          title="Pets"
          dataIndex="pets"
          width={180}
          {...headerCell('pets')}
          render={(value: string | null) => (
            <span style={{ whiteSpace: 'pre-wrap' }}>{value ?? '-'}</span>
          )}
        />
      ),
      notes: (
        <Table.Column<CleaningJobListRow>
          key="notes"
          title="Notes"
          dataIndex="description"
          width={220}
          ellipsis
          {...headerCell('notes')}
          render={(value: string | null, record) => {
            if (!value) return '-'
            const { preview, isLong } = notesPreview(value)
            return (
              <>
                {preview}
                {isLong ? (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      setNotesJob(record)
                    }}
                  >
                    Read more
                  </Button>
                ) : null}
              </>
            )
          }}
        />
      ),
      feedback: (
        <Table.Column<CleaningJobListRow>
          key="feedback"
          title="Feedback"
          {...headerCell('feedback')}
          width={200}
          render={(_, record) => {
            const count = record.feedbacks.length
            if (count === 0) {
              return canCreateFeedback?.can && !isJobCancelled(record) ? (
                <Button
                  type="dashed"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => {
                    setFeedbackJob(record)
                  }}
                >
                  Add feedback
                </Button>
              ) : (
                '-'
              )
            }
            const newest = [...record.feedbacks].sort((x, y) =>
              y.created_at.localeCompare(x.created_at),
            )[0]
            const comment = newest?.feedback ?? 'No comment'
            return (
              <Space size={4} style={{ maxWidth: '100%' }}>
                <Typography.Link
                  ellipsis
                  title={comment}
                  style={{ maxWidth: count > 1 ? 150 : 190, display: 'inline-block' }}
                  onClick={() => {
                    setFeedbackJob(record)
                  }}
                >
                  {comment}
                </Typography.Link>
                {count > 1 && <Tag>{`+${String(count - 1)}`}</Tag>}
              </Space>
            )
          }}
        />
      ),
      rating: (
        <Table.Column<CleaningJobListRow>
          key="rating"
          title="Rating"
          sorter
          sortOrder={sortOrderFor('rating')}
          {...headerCell('rating')}
          render={(_, record) =>
            record.avg_rating === null ? (
              '-'
            ) : (
              <Button
                type="text"
                size="small"
                aria-label="Open feedback"
                onClick={() => {
                  setFeedbackJob(record)
                }}
              >
                <Rate disabled allowHalf value={Math.round(record.avg_rating * 2) / 2} />
                {record.feedbacks.length > 1 && (
                  <Typography.Text type="secondary">
                    avg of {record.feedbacks.length}
                  </Typography.Text>
                )}
              </Button>
            )
          }
        />
      ),
      hours: (
        <Table.Column<CleaningJobListRow>
          key="hours"
          title="Hours"
          sorter
          sortOrder={sortOrderFor('hours')}
          {...headerCell('hours')}
          render={(_, record) => {
            const hasExtension =
              record.extension_count > 0 && record.effective_hours !== record.hours
            const label = (
              <Flex vertical gap={0}>
                <span>{formatHours(record.effective_hours)}</span>
                {hasExtension ? (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {`(orig. ${formatHours(record.hours)})`}
                  </Typography.Text>
                ) : null}
              </Flex>
            )
            if (canExtendHours?.can === true && isJobInProgress(record)) {
              return (
                <Tooltip title="Click to extend hours">
                  <Button
                    type="link"
                    size="small"
                    aria-label={`Extend hours for ${record.client_name}`}
                    style={{ padding: 0, height: 'auto', textAlign: 'left' }}
                    onClick={() => {
                      setExtendHoursJob(record)
                    }}
                  >
                    {label}
                  </Button>
                </Tooltip>
              )
            }
            return label
          }}
        />
      ),
      total_rate: (
        <Table.Column<CleaningJobListRow>
          key="total_rate"
          title="Total Rate (CAD)"
          dataIndex="total_rate"
          sorter
          sortOrder={sortOrderFor('total_rate')}
          {...headerCell('total_rate')}
          render={(value: number) => formatCad(value)}
        />
      ),
      payment_status: (
        <Table.Column<CleaningJobListRow>
          key="payment_status"
          title="Payment Status"
          sorter
          sortOrder={sortOrderFor('payment_status')}
          {...headerCell('payment_status')}
          render={(_, record) => {
            const { label, motif, tooltip } = formatJobPaymentStatus(record)
            const tag = <ColorMotifTag motif={motif}>{label}</ColorMotifTag>
            const linked = record.payment_invoice_id ? (
              <Link to={`/invoices/show/${record.payment_invoice_id}`}>{tag}</Link>
            ) : (
              tag
            )
            return tooltip ? <Tooltip title={tooltip}>{linked}</Tooltip> : linked
          }}
        />
      ),
      actions: (
        <Table.Column<CleaningJobListRow>
          key="actions"
          title="Actions"
          fixed="right"
          render={(_, record) => {
            const lockedInvoice = lockedInvoiceFromJob(record)
            return (
              <Space size="small">
                <ShowButton
                  hideText
                  size="small"
                  resource="cleaning_jobs"
                  recordItemId={record.id}
                />
                {isJobCancelled(record) ? (
                  record.rescheduled_to_job_id ? (
                    <Link
                      to={`/cleaning-jobs/show/${record.rescheduled_to_job_id}`}
                      title="View rescheduled job"
                    >
                      <Button
                        size="small"
                        icon={<CalendarOutlined />}
                        aria-label={`View rescheduled job for ${record.client_name}`}
                      />
                    </Link>
                  ) : canCreateJob?.can === true ? (
                    <Button
                      size="small"
                      icon={<CalendarOutlined />}
                      title="Reschedule"
                      aria-label={`Reschedule ${record.client_name}`}
                      onClick={() => {
                        setRescheduleJob(record)
                      }}
                    />
                  ) : null
                ) : record.status_name === DONE_STATUS_NAME && canCreateInvoice?.can === true ? (
                  lockedInvoice ? (
                    <Link
                      to={`/invoices/show/${lockedInvoice.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`View ${lockedInvoice.invoice_number} (${lockedInvoice.status_name})`}
                    >
                      <Button
                        size="small"
                        color={toColorMotif(invoiceStatus(lockedInvoice.status_id)?.motif)}
                        variant="filled"
                        icon={<FileTextOutlined />}
                        aria-label={`View ${lockedInvoice.status_name.toLowerCase()} invoice ${lockedInvoice.invoice_number} for ${record.client_name}`}
                      />
                    </Link>
                  ) : (
                    // A finished job is invoiced instead of edited; check for existing invoices first.
                    <Button
                      size="small"
                      icon={<FileTextOutlined />}
                      title="Create invoice"
                      aria-label={`Create invoice for ${record.client_name}`}
                      loading={invoiceCheck.checkingJobIds.includes(record.id)}
                      disabled={invoiceCheck.isChecking}
                      onClick={() => {
                        void invoiceCheck.checkAndProceed({
                          cleaningJobIds: [record.id],
                          createUrl: invoiceCreateUrl(record, { ...jobPrefillOptions, timeZone }),
                          jobLabels: buildInvoiceJobLabels([record], timeZone),
                        })
                      }}
                    />
                  )
                ) : (
                  <EditButton
                    hideText
                    size="small"
                    resource="cleaning_jobs"
                    recordItemId={record.id}
                  />
                )}
              </Space>
            )
          }}
        />
      ),
    }
  }, [
    canCreateFeedback?.can,
    canCreateInvoice?.can,
    canCreateJob?.can,
    canEdit?.can,
    canExtendHours?.can,
    cleanersByCompany,
    cleaningTypes,
    invoiceCheck.checkAndProceed,
    invoiceCheck.checkingJobIds,
    invoiceCheck.isChecking,
    jobPrefillOptions,
    preferredPairs,
    query.sortBy,
    query.sortDir,
    runPostDoneChecks,
    statuses,
    timeZone,
  ])

  return (
    <List>
      <div ref={rootRef}>
        <CleaningJobFilterBar value={query.filters} onChange={setFilters} />
        {error && (
          <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
        )}
        {canCreateInvoice?.can === true && selectedJobs.length > 0 ? (
          <Alert
            type={sameCompany ? 'info' : 'warning'}
            showIcon
            style={{ marginBottom: 8, padding: '10px 14px' }}
            role="region"
            aria-label="Selected jobs actions"
            message={
              <Flex gap={12} align="center" wrap justify="space-between">
                <Flex gap={8} align="center" wrap>
                  <Typography.Text strong>{selectedJobs.length} selected</Typography.Text>
                  {selectedCompany ? (
                    <Typography.Text type="secondary">{selectedCompany.name}</Typography.Text>
                  ) : null}
                  <Typography.Text type="secondary">
                    {`${String(uniqueSelectedClients)} ${uniqueSelectedClients === 1 ? 'client' : 'clients'} · ${formatCad(selectedTotal)}`}
                  </Typography.Text>
                </Flex>
                <Flex gap={8} align="center" wrap>
                  <Button
                    type="primary"
                    size="small"
                    icon={<FileTextOutlined />}
                    disabled={!sameCompany || invoiceCheck.isChecking}
                    loading={
                      invoiceCheck.isChecking &&
                      selectedJobIds.every((id) => invoiceCheck.checkingJobIds.includes(id))
                    }
                    onClick={() => {
                      const opts = { ...jobPrefillOptions, timeZone }
                      void invoiceCheck.checkAndProceed({
                        cleaningJobIds: selectedJobIds,
                        createUrl: invoiceCreateUrl(selectedJobs, opts),
                        buildUrlForJobIds: (ids) =>
                          invoiceCreateUrl(
                            selectedJobs.filter((item) => ids.includes(item.id)),
                            opts,
                          ),
                        jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
                      })
                    }}
                  >
                    Create invoice
                  </Button>
                  <Button
                    size="small"
                    onClick={() => {
                      setSelectedJobsMap({})
                    }}
                  >
                    Clear selection
                  </Button>
                </Flex>
              </Flex>
            }
            description={
              !sameCompany
                ? 'Select Done jobs within the same company to create one invoice.'
                : needsClientWarning
                  ? 'Selected jobs belong to different clients; you will pick who to bill on the invoice form.'
                  : undefined
            }
          />
        ) : null}
        <div ref={tableRef}>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleColumnDrag}
          >
            <SortableContext items={order} strategy={horizontalListSortingStrategy}>
              <Table<CleaningJobListRow>
                size="small"
                rowKey="id"
                rowSelection={rowSelection}
                dataSource={data?.rows ?? []}
                loading={isFetching}
                scroll={{ x: 'max-content', y: tableHeight }}
                onChange={handleChange}
                locale={tableLocale}
                components={TABLE_COMPONENTS}
                pagination={{
                  current: query.page,
                  pageSize: query.pageSize,
                  total: data?.total ?? 0,
                  showSizeChanger: true,
                  pageSizeOptions: [10, 25, 50],
                  className: 'cleaning-jobs-pagination',
                  showTotal: () => `Times in ${timeZone}`,
                }}
              >
                {order.map((key) => columns[key])}
                {columns.actions}
              </Table>
            </SortableContext>
          </DndContext>
        </div>
      </div>
      <FeedbackModal
        key={feedbackJob?.id}
        job={feedbackJob}
        timeZone={timeZone}
        readOnly={feedbackJob ? isJobCancelled(feedbackJob) : false}
        onClose={() => {
          setFeedbackJob(null)
        }}
      />
      <NotesModal
        notes={notesJob?.description ?? null}
        clientName={notesJob?.client_name ?? ''}
        onClose={() => {
          setNotesJob(null)
        }}
      />
      <RescheduleJobModal
        key={rescheduleJob?.id}
        job={
          rescheduleJob
            ? {
                id: rescheduleJob.id,
                clientName: rescheduleJob.client_name,
                schedule: rescheduleJob.schedule,
              }
            : null
        }
        timeZone={timeZone}
        onClose={() => {
          setRescheduleJob(null)
        }}
      />
      <ExtendHoursModal
        job={
          extendHoursJob
            ? {
                id: extendHoursJob.id,
                clientName: extendHoursJob.client_name,
                schedule: extendHoursJob.schedule,
                originalHours: extendHoursJob.hours,
                currentHours: extendHoursJob.effective_hours,
              }
            : null
        }
        timeZone={timeZone}
        onClose={() => {
          setExtendHoursJob(null)
        }}
      />
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
      <PostDoneChecksModal {...postDoneModalProps} />
    </List>
  )
}
