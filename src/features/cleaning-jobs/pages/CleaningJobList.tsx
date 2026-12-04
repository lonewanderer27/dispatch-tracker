import { useLayoutEffect, useRef, useState } from 'react'
import { EditButton, List, ShowButton } from '@refinedev/antd'
import { Alert, Button, Empty, Rate, Space, Table, Typography, type TableProps } from 'antd'
import {
  DEFAULT_QUERY,
  EMPTY_FILTERS,
  hasActiveFilters,
  type CleaningJobFilters,
  type CleaningJobSortKey,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { firstName } from '@/features/cleaning-jobs/utils/cleanerName'
import { useCleaningJobs } from '@/features/cleaning-jobs/hooks/useCleaningJobs'
import { useCleaningJobUrlQuery } from '@/features/cleaning-jobs/hooks/useCleaningJobUrlQuery'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import '@/features/cleaning-jobs/pages/CleaningJobList.css'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { CleaningJobListRow } from '@/types/db'
import { CleaningJobFilterBar } from '@/features/cleaning-jobs/components/CleaningJobFilterBar'
import { FeedbackModal } from '@/features/cleaning-jobs/components/FeedbackModal'
import { NotesModal } from '@/features/cleaning-jobs/components/NotesModal'
import { notesPreview } from '@/features/cleaning-jobs/utils/notesPreview'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { AddressLink } from '@/shared/maps/AddressLink'
import { FitTags } from '@/shared/ui/FitTags'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
/** Room under the table for its header row, the pagination and the page padding. */
const TABLE_CHROME_PX = 170
/** The table never gets shorter than this, however small the window is. */
const MIN_TABLE_PX = 240
const SORT_KEYS: readonly CleaningJobSortKey[] = [
  'schedule',
  'client',
  'status',
  'cleaning_type',
  'rating',
  'rate',
]

function isSortKey(key: unknown): key is CleaningJobSortKey {
  return SORT_KEYS.some((sortKey) => sortKey === key)
}

export function CleaningJobList() {
  const { timeZone, isLoaded } = usePreferredTimeZone()
  // The filters, sort and page live in the URL (T3C-F38), so refresh, Back and shared links work.
  const [query, setQuery] = useCleaningJobUrlQuery()
  const [feedbackJob, setFeedbackJob] = useState<CleaningJobListRow | null>(null)
  const [notesJob, setNotesJob] = useState<CleaningJobListRow | null>(null)
  const { data, isFetching, error } = useCleaningJobs(query, timeZone, isLoaded)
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

  const sortOrderFor = (key: CleaningJobSortKey) =>
    query.sortBy === key ? (query.sortDir === 'asc' ? 'ascend' : 'descend') : null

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

  return (
    <List>
      <div ref={rootRef}>
        <CleaningJobFilterBar value={query.filters} onChange={setFilters} />
        {error && (
          <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
        )}
        <div ref={tableRef}>
          <Table<CleaningJobListRow>
            size="small"
            rowKey="id"
            dataSource={data?.rows ?? []}
            loading={isFetching}
            scroll={{ x: 'max-content', y: tableHeight }}
            onChange={handleChange}
            locale={tableLocale}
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
            <Table.Column<CleaningJobListRow>
              title="Assignee"
              width={180}
              render={(_, record) =>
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
              }
            />
            <Table.Column<CleaningJobListRow>
              title="Company"
              render={(_, record) => (
                <CompanyTag
                  company={{ name: record.company_name, color_motif: record.company_color }}
                />
              )}
            />
            <Table.Column<CleaningJobListRow>
              key="status"
              title="Status"
              sorter
              sortOrder={sortOrderFor('status')}
              render={(_, record) => (
                <ColorMotifTag motif={record.status_color}>{record.status_name}</ColorMotifTag>
              )}
            />
            <Table.Column<CleaningJobListRow>
              key="schedule"
              title="Scheduled Date"
              dataIndex="schedule"
              sorter
              // The list starts newest first, so a click must go to oldest first, and switching to this
              // column from another one starts newest first. The default order of the cycle is ascending.
              sortDirections={['descend', 'ascend']}
              sortOrder={sortOrderFor('schedule')}
              render={(value: string) => formatSchedule(value, timeZone)}
            />
            <Table.Column<CleaningJobListRow>
              key="client"
              title="Client Name"
              dataIndex="client_name"
              sorter
              sortOrder={sortOrderFor('client')}
            />
            <Table.Column<CleaningJobListRow>
              title="Address"
              dataIndex="address"
              render={(value: string | null) => <AddressLink address={value} />}
            />
            <Table.Column<CleaningJobListRow>
              key="cleaning_type"
              title="Cleaning Type"
              sorter
              sortOrder={sortOrderFor('cleaning_type')}
              render={(_, record) => (
                <Space wrap>
                  {record.cleaning_types.map((type) => (
                    <ColorMotifTag key={type.name} motif={type.color}>
                      {type.name}
                    </ColorMotifTag>
                  ))}
                </Space>
              )}
            />
            <Table.Column<CleaningJobListRow>
              title="Pets"
              dataIndex="pets"
              width={180}
              render={(value: string | null) => (
                <span style={{ whiteSpace: 'pre-wrap' }}>{value ?? '-'}</span>
              )}
            />
            <Table.Column<CleaningJobListRow>
              title="Notes"
              dataIndex="description"
              width={220}
              ellipsis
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
            <Table.Column<CleaningJobListRow>
              title="Feedback"
              render={(_, record) => {
                if (record.feedbacks.length === 0) return '-'
                if (record.feedbacks.length === 1) return record.feedbacks[0]?.feedback ?? '-'
                return (
                  <Button
                    size="small"
                    onClick={() => {
                      setFeedbackJob(record)
                    }}
                  >
                    View all ({record.feedbacks.length})
                  </Button>
                )
              }}
            />
            <Table.Column<CleaningJobListRow>
              key="rating"
              title="Rating"
              sorter
              sortOrder={sortOrderFor('rating')}
              render={(_, record) =>
                record.avg_rating === null ? (
                  '-'
                ) : (
                  <Space size={4}>
                    <Rate disabled allowHalf value={Math.round(record.avg_rating * 2) / 2} />
                    {record.feedbacks.length > 1 && (
                      <Typography.Text type="secondary">
                        avg of {record.feedbacks.length}
                      </Typography.Text>
                    )}
                  </Space>
                )
              }
            />
            <Table.Column<CleaningJobListRow>
              title="Rate (CAD)"
              dataIndex="rate"
              key="rate"
              sorter
              sortOrder={sortOrderFor('rate')}
              render={(value: number) => CAD.format(value)}
            />
            <Table.Column<CleaningJobListRow>
              title="Actions"
              fixed="right"
              render={(_, record) => (
                <Space size="small">
                  <ShowButton
                    hideText
                    size="small"
                    resource="cleaning_jobs"
                    recordItemId={record.id}
                  />
                  <EditButton
                    hideText
                    size="small"
                    resource="cleaning_jobs"
                    recordItemId={record.id}
                  />
                </Space>
              )}
            />
          </Table>
        </div>
      </div>
      <FeedbackModal
        job={feedbackJob}
        timeZone={timeZone}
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
    </List>
  )
}
