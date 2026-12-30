import { useList } from '@refinedev/core'
import { MinusOutlined, PlusOutlined } from '@ant-design/icons'
import { Grid, Tag, Tooltip, Transfer } from 'antd'
import type { Dayjs } from 'dayjs'
import { PreferredStar } from '@/features/cleaning-jobs/components/PreferredStar'
import { useCleanersHours } from '@/features/cleaning-jobs/hooks/useCleanersHours'
import { usePreferredCleanerIds } from '@/features/cleaning-jobs/hooks/usePreferredCleanerIds'
import { cleanerHoursWeek } from '@/features/cleaning-jobs/utils/cleanerHoursWeek'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'
import { compareCleaners } from '@/shared/cleaner/cleanerOrder'
import type { Cleaner } from '@/types/db'
import './CleanerAssignment.css'

interface Props {
  /** The ids of the assigned cleaners. Form.Item passes this in. */
  value?: string[]
  onChange?: (value: string[]) => void
  /** The chosen company. Only cleaners who work for it are listed; with none, nobody is. */
  companyId?: string
  /** The chosen client. Their preferred cleaners who work for the company are listed first and tagged. */
  clientId?: string
  /**
   * The cleaners already on the job (edit screen). One of them who does not work for the company
   * any more is still listed under Assigned, tagged and locked: they cannot be removed.
   */
  keptCleaners?: Cleaner[]
  /** Selected job schedule (wall-clock Dayjs in `timeZone`), used to show that week's capacity. */
  schedule?: Dayjs
  /** User's preferred IANA time zone (loaded); capacity stays hidden until both schedule and zone are ready. */
  timeZone?: string
}

/** A company_cleaners row with the cleaner it links to. */
interface CompanyCleanerLink {
  cleaner_id: string
  cleaners: Cleaner | null
}

function capacityFillColor(percent: number): string {
  if (percent >= 80) return 'rgba(255, 77, 79, 0.16)'
  if (percent >= 50) return 'rgba(250, 173, 20, 0.2)'
  return 'rgba(82, 196, 26, 0.16)'
}

/**
 * Two lists side by side: the cleaners who can be assigned (Available) and the ones who are
 * (Assigned). Only cleaners who work for the chosen company are offered. Moving a cleaner changes
 * the form value. Search narrows a list by name; once a date and time are chosen, each cleaner
 * displays weekly utilization booked, splitting each job's effective hours evenly across its
 * assigned cleaners (or 100% to a single assigned cleaner).
 */
export function CleanerAssignment({
  value = [],
  onChange,
  companyId,
  clientId,
  keptCleaners = [],
  schedule,
  timeZone,
}: Props) {
  // Below md the two lists stack vertically: side by side they overflow a phone-width screen.
  const screens = Grid.useBreakpoint()
  const stacked = !screens.md
  // The chosen company's cleaners: its company_cleaners links, each with the cleaner embedded.
  // Loaded once (no paging); search runs in the browser. Nothing is loaded until a company is chosen.
  const { result, query } = useList<CompanyCleanerLink>({
    resource: 'company_cleaners',
    pagination: { mode: 'off' },
    filters: companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [],
    meta: { select: 'cleaner_id, cleaners(id, first_name, middle_name, last_name)' },
    queryOptions: { enabled: Boolean(companyId) },
  })
  const cleaners = companyId
    ? result.data.flatMap((link) => (link.cleaners ? [link.cleaners] : [])).sort(compareCleaners)
    : []
  // The client's preferred cleaners come first; each group keeps the usual name order.
  const preferredIds = usePreferredCleanerIds(clientId)
  const ordered = [
    ...cleaners.filter((cleaner) => preferredIds.has(cleaner.id)),
    ...cleaners.filter((cleaner) => !preferredIds.has(cleaner.id)),
  ]
  // A cleaner on the job who is not in the company's list any more: shown, but locked.
  const listedIds = new Set(cleaners.map((cleaner) => cleaner.id))
  const locked = companyId
    ? keptCleaners.filter((cleaner) => !listedIds.has(cleaner.id)).sort(compareCleaners)
    : []
  const dataSource = [
    ...ordered.map((cleaner) => ({
      key: cleaner.id,
      title: cleanerLabel(cleaner),
      preferred: preferredIds.has(cleaner.id),
      locked: false,
    })),
    ...locked.map((cleaner) => ({
      key: cleaner.id,
      title: cleanerLabel(cleaner),
      preferred: false,
      locked: true,
    })),
  ]

  const week = timeZone ? cleanerHoursWeek(schedule) : null
  const { data: hoursRows } = useCleanersHours(
    week?.dateFrom,
    week?.dateTo,
    timeZone ?? 'America/Edmonton',
    Boolean(companyId && week),
  )
  const hoursByCleanerId = new Map((hoursRows ?? []).map((row) => [row.cleaner_id, row]))

  return (
    <Transfer
      className={stacked ? 'cleaner-transfer cleaner-transfer-stacked' : 'cleaner-transfer'}
      dataSource={dataSource.map((item) => ({ ...item, disabled: item.locked }))}
      targetKeys={value}
      onChange={(nextTargetKeys) => {
        onChange?.(nextTargetKeys.map(String))
      }}
      showSearch
      filterOption={(input, item) => item.title.toLowerCase().includes(input.trim().toLowerCase())}
      render={(item) => {
        const hoursInfo = week ? hoursByCleanerId.get(item.key) : undefined
        const statusBreakdown = hoursInfo
          ? Object.entries(hoursInfo.hours_by_status)
              .filter(([, hours]) => hours > 0)
              .map(([status, hours]) => `${status}: ${String(hours)}h`)
              .join(', ')
          : ''
        const rawTotalHours = hoursInfo
          ? Object.values(hoursInfo.hours_by_status).reduce((sum, hours) => sum + hours, 0)
          : 0
        const totalHours = Math.round(rawTotalHours * 100) / 100
        const percent =
          hoursInfo?.utilization !== null && hoursInfo?.utilization !== undefined
            ? Math.min(100, Math.max(0, Math.round(hoursInfo.utilization)))
            : null

        const row = (
          <span className="cleaner-transfer-item">
            {percent !== null ? (
              <span className="cleaner-capacity-track">
                <span
                  className="cleaner-capacity-fill"
                  role="progressbar"
                  aria-label={`${item.title} utilization`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                  style={{
                    width: `${String(percent)}%`,
                    backgroundColor: capacityFillColor(percent),
                  }}
                />
              </span>
            ) : null}
            <span className="cleaner-transfer-item-header">
              <span className="cleaner-transfer-item-name">
                <span>{item.title}</span>
                {item.locked ? (
                  <Tag style={{ marginInlineStart: 8 }}>No longer with the company</Tag>
                ) : null}
              </span>
              {item.locked ? null : (
                <PreferredStar
                  clientId={clientId}
                  cleanerId={item.key}
                  preferred={item.preferred}
                />
              )}
            </span>
          </span>
        )

        if (!hoursInfo) return row

        const hoursSummary =
          totalHours > 0 ? `${String(totalHours)}h (${statusBreakdown})` : '0h booked'
        const tooltipTitle =
          percent !== null
            ? `${String(percent)}% utilized · ${hoursSummary}`
            : totalHours > 0
              ? `Hours not set · ${hoursSummary}`
              : 'Hours not set'

        return <Tooltip title={tooltipTitle}>{row}</Tooltip>
      }}
      titles={['Available', 'Assigned']}
      operations={
        [
          <Tooltip key="add" title="Add">
            <PlusOutlined aria-label="Add" />
          </Tooltip>,
          <Tooltip key="remove" title="Remove">
            <MinusOutlined aria-label="Remove" />
          </Tooltip>,
        ] as unknown as string[]
      }
      listStyle={{ width: '100%', minHeight: 280 }}
      locale={{
        searchPlaceholder: 'Search cleaners',
        notFoundContent: [
          !companyId
            ? 'Choose a company first'
            : query.isLoading
              ? 'Loading cleaners…'
              : 'No cleaners work for this company',
          'No cleaners assigned yet',
        ],
      }}
    />
  )
}
