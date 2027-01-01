import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useList } from '@refinedev/core'
import dayjs from 'dayjs'
import type { GetRef } from 'antd'
import '@/features/cleaning-jobs/components/CleaningJobFilterBar.css'
import { CloseOutlined, FilterOutlined } from '@ant-design/icons'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DatePicker,
  Flex,
  Input,
  Rate,
  Segmented,
  Select,
  Space,
  Tag,
  Typography,
  Tooltip,
} from 'antd'
import {
  DATE_RANGE_LABELS,
  EMPTY_FILTERS,
  PAYMENT_STATUS_FILTER_OPTIONS,
  type CleaningJobFilters,
  type DateRangeKey,
  type PaymentStatusFilter,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import {
  buildFilterChips,
  countPanelFilters,
  ratingLabel,
} from '@/features/cleaning-jobs/utils/filterChips'
import { useClientFilterSelect } from '@/shared/client-select/useClientFilterSelect'
import type { Cleaner, CleaningStatus, CleaningType, Company, RecurringType } from '@/types/db'

interface Props {
  value: CleaningJobFilters
  onChange: (filters: CleaningJobFilters) => void
}

interface Option {
  value: string
  label: string
}

/** One multi-select in the "Filters" panel. `key` builds the input id. */
interface IdFilter {
  key: string
  field:
    | 'cleanerIds'
    | 'companyIds'
    | 'cleaningStatusIds'
    | 'clientIds'
    | 'cleaningTypeIds'
    | 'recurringTypeIds'
  label: string
  placeholder: string
  options: Option[]
}

const DATE_FORMAT = 'YYYY-MM-DD'
const DATE_RANGE_OPTIONS = (Object.keys(DATE_RANGE_LABELS) as DateRangeKey[]).map((key) => ({
  value: key,
  label: DATE_RANGE_LABELS[key],
}))

const RATING_OPTIONS = [5, 4, 3, 2, 1, 0].map((n) => ({
  value: n,
  title: ratingLabel(n),
  label: (
    <Space size={4}>
      <Rate disabled count={5} value={n} style={{ fontSize: 12 }} />
      <span>{ratingLabel(n)}</span>
    </Space>
  ),
}))

/** Select options sorted by sort_order (for statuses) or label (others). */
function toOptions<T extends { id: string; sort_order?: number }>(
  rows: T[],
  label: (row: T) => string,
  sortByOrder?: boolean,
): Option[] {
  return rows
    .map((row) => ({ value: row.id, label: label(row), order: row.sort_order }))
    .sort((a, b) => {
      if (sortByOrder && a.order != null && b.order != null) {
        return a.order - b.order
      }
      return a.label.localeCompare(b.label)
    })
    .map(({ value, label: optionLabel }) => ({ value, label: optionLabel }))
}

function toLookup(options: Option[]): Map<string, string> {
  return new Map(options.map((option) => [option.value, option.label]))
}

/** Date range, feedback search, the "Filters" panel and the removable chips of active filters. */
/** Each filter in the panel takes at least 160px and shares the line; a filter that does not fit wraps. */
const PANEL_SELECT_STYLE = { flex: '1 1 180px', minWidth: 160 } as const

export function CleaningJobFilterBar({ value, onChange }: Props) {
  const ids = useId()
  const [panelOpen, setPanelOpen] = useState(false)
  // Choosing Custom range asks for the start date to be focused once the card is open.
  const [startFocusRequest, setStartFocusRequest] = useState(0)
  const pickerRef = useRef<GetRef<typeof DatePicker.RangePicker>>(null)
  useEffect(() => {
    if (startFocusRequest > 0) pickerRef.current?.focus()
    // Runs only when a focus is asked for, not when the card opens by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startFocusRequest])
  // Reference option lists with narrow columns; clients use paginated server-side search.
  const { result: cleanerRows } = useList<Cleaner>({
    resource: 'cleaners',
    pagination: { mode: 'off' },
    meta: { select: 'id, first_name, middle_name, last_name' },
    liveMode: 'off',
  })
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
  })
  const clientSelect = useClientFilterSelect(value.clientIds, panelOpen)
  const { result: typeRows } = useList<CleaningType>({
    resource: 'cleaning_types',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
  })
  const { result: statusRows } = useList<CleaningStatus>({
    resource: 'cleaning_statuses',
    pagination: { mode: 'off' },
    meta: { select: 'id, name, sort_order' },
    liveMode: 'off',
  })
  const { result: recurringRows } = useList<RecurringType>({
    resource: 'recurring_types',
    pagination: { mode: 'off' },
    meta: { select: 'id, name, sort_order' },
    liveMode: 'off',
  })
  const cleaners = useMemo(
    () =>
      toOptions(cleanerRows.data, (c) =>
        [c.first_name, c.middle_name, c.last_name].filter(Boolean).join(' '),
      ),
    [cleanerRows.data],
  )
  const companies = useMemo(() => toOptions(companyRows.data, (c) => c.name), [companyRows.data])
  const cleaningStatuses = useMemo(
    () => toOptions(statusRows.data, (s) => s.name, true),
    [statusRows.data],
  )
  const cleaningTypes = useMemo(() => toOptions(typeRows.data, (c) => c.name), [typeRows.data])
  const recurringTypes = useMemo(
    () => toOptions(recurringRows.data, (r) => r.name, true),
    [recurringRows.data],
  )

  const chips = useMemo(
    () =>
      buildFilterChips(value, {
        cleaners: toLookup(cleaners),
        companies: toLookup(companies),
        cleaningStatuses: toLookup(cleaningStatuses),
        clients: clientSelect.labelMap,
        cleaningTypes: toLookup(cleaningTypes),
        recurringTypes: toLookup(recurringTypes),
      }),
    [
      value,
      cleaners,
      companies,
      cleaningStatuses,
      clientSelect.labelMap,
      cleaningTypes,
      recurringTypes,
    ],
  )
  const panelCount = countPanelFilters(value)
  // Picking a date range: a custom range opens the card; another range closes it when nothing else is
  // filtered, so the card is not left open for nothing.
  const chooseDateRange = (dateRange: DateRangeKey) => {
    onChange({ ...value, dateRange, dateFrom: null, dateTo: null })
    if (dateRange === 'custom') {
      setPanelOpen(true)
      setStartFocusRequest((n) => n + 1)
    } else if (countPanelFilters(value) === 0 && value.search.trim() === '') {
      setPanelOpen(false)
    }
  }
  const panelId = `${ids}-panel`
  const filterLabel = panelOpen
    ? 'Hide filters'
    : panelCount > 0
      ? `Show filters (${String(panelCount)} active)`
      : 'Show filters'

  const idFilters: IdFilter[] = [
    {
      key: 'cleaner',
      field: 'cleanerIds',
      label: 'Cleaner',
      placeholder: 'Any cleaner',
      options: cleaners,
    },
    {
      key: 'company',
      field: 'companyIds',
      label: 'Company',
      placeholder: 'Any company',
      options: companies,
    },
    {
      key: 'status',
      field: 'cleaningStatusIds',
      label: 'Status',
      placeholder: 'Any status',
      options: cleaningStatuses,
    },
    {
      key: 'cleaning-type',
      field: 'cleaningTypeIds',
      label: 'Cleaning type',
      placeholder: 'Any cleaning type',
      options: cleaningTypes,
    },
    {
      key: 'recurring-type',
      field: 'recurringTypeIds',
      label: 'Recurring',
      placeholder: 'Any recurring type',
      options: recurringTypes,
    },
  ]

  return (
    <div style={{ marginBottom: 16 }}>
      <Flex wrap gap="small" align="center">
        <div className="filter-dates-wide" style={{ maxWidth: '100%', overflowX: 'auto' }}>
          <Segmented<DateRangeKey>
            aria-label="Date range"
            value={value.dateRange}
            options={DATE_RANGE_OPTIONS}
            onChange={chooseDateRange}
          />
        </div>
        <Select<DateRangeKey>
          className="filter-dates-narrow"
          aria-label="Date range"
          value={value.dateRange}
          options={DATE_RANGE_OPTIONS}
          style={{ width: '100%' }}
          onChange={chooseDateRange}
        />
        <Flex gap="small" align="center" style={{ marginLeft: 'auto' }}>
          <Badge count={panelCount} size="small" title="">
            <Tooltip title={filterLabel}>
              <Button
                icon={<FilterOutlined />}
                aria-label={filterLabel}
                aria-expanded={panelOpen}
                aria-controls={panelId}
                type={panelOpen ? 'primary' : 'default'}
                onClick={() => {
                  setPanelOpen(!panelOpen)
                }}
              />
            </Tooltip>
          </Badge>
          <Input.Search
            aria-label="Search pets, notes, address or feedback"
            allowClear
            enterButton
            placeholder="Search pets, notes, address, feedback"
            className="cleaning-jobs-search"
            style={{ maxWidth: '100%' }}
            defaultValue={value.search}
            key={value.search}
            onSearch={(search) => {
              onChange({ ...value, search })
            }}
          />
        </Flex>
      </Flex>
      {panelOpen && (
        <Card size="small" id={panelId} style={{ marginTop: 12 }}>
          <Flex wrap gap="small" align="center">
            <DatePicker.RangePicker
              ref={pickerRef}
              aria-label="Custom scheduled date range"
              allowEmpty={[true, true]}
              placeholder={['From date', 'To date']}
              classNames={{ popup: { root: 'cleaning-jobs-range-popup' } }}
              style={{ width: 280, maxWidth: '100%' }}
              value={[
                value.dateFrom ? dayjs(value.dateFrom) : null,
                value.dateTo ? dayjs(value.dateTo) : null,
              ]}
              onChange={(dates) => {
                const dateFrom = dates?.[0]?.format(DATE_FORMAT) ?? null
                const dateTo = dates?.[1]?.format(DATE_FORMAT) ?? null
                // Dates picked here are a custom range; clearing both returns to All.
                onChange({
                  ...value,
                  dateRange: dateFrom === null && dateTo === null ? 'all' : 'custom',
                  dateFrom,
                  dateTo,
                })
              }}
            />
            {idFilters.map(({ key, field, label, placeholder, options }) => (
              <Select
                key={key}
                id={`${ids}-${key}`}
                aria-label={label}
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                maxTagCount="responsive"
                placeholder={placeholder}
                style={PANEL_SELECT_STYLE}
                options={options}
                value={value[field]}
                onChange={(selectedIds: string[]) => {
                  onChange({ ...value, [field]: selectedIds })
                }}
              />
            ))}
            <Select
              id={`${ids}-client`}
              aria-label="Client"
              mode="multiple"
              allowClear
              maxTagCount="responsive"
              placeholder="Any client"
              style={PANEL_SELECT_STYLE}
              {...clientSelect.selectProps}
              value={value.clientIds}
              onChange={(selectedIds: string[]) => {
                clientSelect.rememberSelected(selectedIds)
                onChange({ ...value, clientIds: selectedIds })
              }}
            />
            <Select
              id={`${ids}-payment-status`}
              aria-label="Payment status"
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              maxTagCount="responsive"
              placeholder="Any payment status"
              style={PANEL_SELECT_STYLE}
              options={[...PAYMENT_STATUS_FILTER_OPTIONS]}
              value={value.paymentStatuses}
              onChange={(paymentStatuses: PaymentStatusFilter[]) => {
                onChange({ ...value, paymentStatuses })
              }}
            />
            <Select
              id={`${ids}-rating`}
              aria-label="Rating"
              mode="multiple"
              allowClear
              maxTagCount="responsive"
              optionLabelProp="title"
              placeholder="Any rating"
              style={PANEL_SELECT_STYLE}
              options={RATING_OPTIONS}
              value={value.ratings}
              onChange={(ratings: number[]) => {
                onChange({ ...value, ratings })
              }}
            />
            <Checkbox
              checked={value.uninvoicedOnly === true}
              onChange={(event) => {
                onChange({ ...value, uninvoicedOnly: event.target.checked })
              }}
            >
              Uninvoiced only
            </Checkbox>
          </Flex>
          <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
            Several values in one filter match any of them. Different filters must all match.
          </Typography.Text>
        </Card>
      )}
      {chips.length > 0 && (
        <Flex
          wrap
          gap={6}
          align="center"
          style={{ marginTop: 12 }}
          role="group"
          aria-label="Active filters"
        >
          <Typography.Text type="secondary">Active filters:</Typography.Text>
          {chips.map((chip) => (
            <Tag key={chip.key} style={{ marginInlineEnd: 0, paddingInlineEnd: 0 }}>
              {chip.label}
              <Button
                type="text"
                size="small"
                icon={<CloseOutlined />}
                aria-label={`Remove ${chip.label}`}
                onClick={() => {
                  onChange(chip.next)
                }}
              />
            </Tag>
          ))}
          <Button
            type="link"
            size="small"
            onClick={() => {
              onChange(EMPTY_FILTERS)
            }}
          >
            Clear all
          </Button>
        </Flex>
      )}
    </div>
  )
}
