import { Area, Bar, Column, DualAxes } from '@ant-design/charts'
import { Col, Row } from 'antd'
import { DashboardChartCard } from '@/features/dashboard/components/DashboardChartCard'
import { useDashboardBookedHoursVsCapacity } from '@/features/dashboard/hooks/useDashboardBookedHoursVsCapacity'
import { useDashboardCancellationsByMonth } from '@/features/dashboard/hooks/useDashboardCancellationsByMonth'
import { useDashboardCleanerUtilization } from '@/features/dashboard/hooks/useDashboardCleanerUtilization'
import { useDashboardInvoicedVsCollected } from '@/features/dashboard/hooks/useDashboardInvoicedVsCollected'
import { useDashboardJobsWeekByStatus } from '@/features/dashboard/hooks/useDashboardJobsWeekByStatus'
import { useDashboardReceivablesAging } from '@/features/dashboard/hooks/useDashboardReceivablesAging'
import { integerYScale, numericYScale } from '@/features/dashboard/utils/chartScale'
import {
  formatCurrencyAxis,
  formatHoursAxis,
  formatMonthDayLabel,
  formatMonthLabel,
  formatPercentAxis,
  formatShortDayLabel,
  motifHex,
} from '@/features/dashboard/utils/dashboardFormat'
import {
  resolveMonthlyTrendRange,
  type ResolvedDateWindow,
} from '@/features/dashboard/utils/dashboardPeriod'
import { useResolvedTheme } from '@/shared/theme/useResolvedTheme'

interface Props {
  window: ResolvedDateWindow
  timeZone: string
}

function JobsWeekChart({ timeZone, mode }: { timeZone: string; mode: 'light' | 'dark' }) {
  const { data, isLoading, error } = useDashboardJobsWeekByStatus(timeZone)
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    day: formatShortDayLabel(row.day),
    status: row.status_name,
    jobs: row.job_count,
    motif: row.color_motif,
  }))
  const statuses = Array.from(new Map(chartData.map((r) => [r.status, r.motif])).entries())
  const dayTotals = new Map<string, number>()
  for (const row of chartData) {
    dayTotals.set(row.day, (dayTotals.get(row.day) ?? 0) + row.jobs)
  }
  const maxDayJobs = Math.max(0, ...dayTotals.values())
  const totalJobs = chartData.reduce((sum, r) => sum + r.jobs, 0)

  return (
    <DashboardChartCard
      title="Jobs this week by status"
      subtitle="Current Monday–Sunday schedule in your time zone"
      snapshot
      isLoading={isLoading}
      error={error}
      isEmpty={totalJobs === 0}
      emptyText="No jobs scheduled this week"
    >
      <Column
        autoFit
        data={chartData}
        xField="day"
        yField="jobs"
        colorField="status"
        stack
        height={240}
        theme={theme}
        style={{ maxWidth: 48 }}
        axis={{ x: { title: false, labelAutoHide: false } }}
        scale={{
          y: integerYScale(maxDayJobs),
          color: {
            domain: statuses.map(([name]) => name),
            range: statuses.map(([, motif]) => motifHex(motif, mode)),
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

function InvoicedVsCollectedChart({
  window,
  mode,
}: {
  window: ResolvedDateWindow
  mode: 'light' | 'dark'
}) {
  const trend = resolveMonthlyTrendRange(window)
  const { data, isLoading, error } = useDashboardInvoicedVsCollected(trend.dateFrom, trend.dateTo)
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const chartData = rows.flatMap((row) => {
    const month = formatMonthLabel(row.month_start)
    return [
      { month, kind: 'Invoiced (ex. GST)', amount: row.invoiced_amount },
      { month, kind: 'Collected (incl. GST & tip)', amount: row.collected_amount },
    ]
  })
  const maxAmount = Math.max(0, ...rows.flatMap((r) => [r.invoiced_amount, r.collected_amount]))
  const hasAny = rows.some((r) => r.invoiced_amount > 0 || r.collected_amount > 0)
  const subtitle = trend.isTrailingSixMonths
    ? '6-month trend · Pre-tax invoiced subtotal vs cash payments received'
    : 'Pre-tax invoiced subtotal vs cash payments received (incl. GST & tip)'

  return (
    <DashboardChartCard
      title="Invoiced vs collected per month"
      subtitle={subtitle}
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
    >
      <Column
        autoFit
        data={chartData}
        xField="month"
        yField="amount"
        colorField="kind"
        group
        height={240}
        theme={theme}
        style={{ maxWidth: 44 }}
        axis={{
          x: { title: false, labelAutoHide: false },
          y: { title: false, labelFormatter: formatCurrencyAxis },
        }}
        scale={{
          y: numericYScale(maxAmount, 100),
          color: {
            domain: ['Invoiced (ex. GST)', 'Collected (incl. GST & tip)'],
            range: [
              mode === 'dark' ? '#597ef7' : '#2f54eb',
              mode === 'dark' ? '#3fb8c9' : '#0b6b7a',
            ],
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

function BookedHoursChart({ timeZone, mode }: { timeZone: string; mode: 'light' | 'dark' }) {
  const { data, isLoading, error } = useDashboardBookedHoursVsCapacity(timeZone)
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    day: formatMonthDayLabel(row.day),
    booked: row.booked_hours,
    capacity: row.capacity_hours,
  }))
  const maxHours = Math.max(0, ...chartData.flatMap((r) => [r.booked, r.capacity]))
  const yScale = numericYScale(maxHours, 10)
  const hasAny = chartData.some((r) => r.booked > 0 || r.capacity > 0)
  const bookedColor = mode === 'dark' ? '#597ef7' : '#2f54eb'
  const capacityColor = mode === 'dark' ? '#3fb8c9' : '#0b6b7a'

  return (
    <DashboardChartCard
      title="Booked hours vs capacity (next 14 days)"
      subtitle="Cleaner-hours booked per day vs daily average (weekly hours ÷ 7)"
      snapshot
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
    >
      {chartData.every((r) => r.capacity === 0) ? (
        <Area
          autoFit
          data={chartData}
          xField="day"
          yField="booked"
          shapeField="smooth"
          height={240}
          theme={theme}
          axis={{ y: { title: false, labelFormatter: formatHoursAxis } }}
          scale={{ y: yScale }}
        />
      ) : (
        <DualAxes
          autoFit
          data={chartData}
          xField="day"
          height={240}
          theme={theme}
          legend={{ color: { position: 'top', itemMarker: 'hyphen' } }}
          scale={{
            x: { padding: 0.08 },
            color: {
              domain: ['Booked hours', 'Daily capacity avg'],
              range: [bookedColor, capacityColor],
            },
          }}
          children={[
            {
              type: 'area',
              yField: 'booked',
              colorField: () => 'Booked hours',
              shapeField: 'smooth',
              scale: { y: { ...yScale, key: 'hours', independent: false } },
              axis: {
                x: { title: false },
                y: { title: false, tick: true, labelFormatter: formatHoursAxis },
              },
              style: { fillOpacity: 0.22, stroke: bookedColor, lineWidth: 2, fill: bookedColor },
            },
            {
              type: 'line',
              yField: 'capacity',
              colorField: () => 'Daily capacity avg',
              scale: { y: { ...yScale, key: 'hours', independent: false } },
              axis: {
                x: { title: false },
                y: { title: false, tick: true, labelFormatter: formatHoursAxis },
              },
              style: {
                stroke: capacityColor,
                lineWidth: 2,
                lineDash: [5, 4],
              },
            },
          ]}
        />
      )}
    </DashboardChartCard>
  )
}

function ReceivablesAgingChart({ timeZone, mode }: { timeZone: string; mode: 'light' | 'dark' }) {
  const { data, isLoading, error } = useDashboardReceivablesAging(timeZone)
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    bucket: row.bucket,
    amount: row.amount,
  }))
  const maxAmount = Math.max(0, ...chartData.map((r) => r.amount))
  const hasAny = chartData.some((r) => r.amount > 0)

  return (
    <DashboardChartCard
      title="Receivables aging"
      subtitle="Open Sent & Partially Paid balances by days overdue"
      snapshot
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
      emptyText="No open receivables"
    >
      <Column
        autoFit
        data={chartData}
        xField="bucket"
        yField="amount"
        colorField="bucket"
        height={240}
        theme={theme}
        style={{ maxWidth: 48 }}
        axis={{
          x: { title: false, labelAutoHide: false },
          y: { title: false, labelFormatter: formatCurrencyAxis },
        }}
        scale={{
          y: numericYScale(maxAmount, 100),
          color: {
            domain: ['Not due', '0–30 days', '31–60 days', '61–90 days', '90+ days'],
            range: [
              mode === 'dark' ? '#3fb8c9' : '#0b6b7a',
              '#faad14',
              '#fa8c16',
              '#cf1322',
              '#820014',
            ],
          },
        }}
        legend={false}
      />
    </DashboardChartCard>
  )
}

function CleanerUtilizationChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardCleanerUtilization(
    window.dateFrom,
    window.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const zeroBookedCount = rows.filter((row) => row.booked_hours === 0).length
  const chartData = rows
    .filter((row) => row.booked_hours > 0)
    .map((row) => {
      const pct = row.utilization_percent ?? 0
      return {
        cleaner: row.cleaner_name,
        utilization: pct,
        bookedHours: row.booked_hours,
        capacityHours: row.capacity_hours,
        band: pct > 100 ? 'Over 100%' : pct >= 85 ? '85–100%' : 'Normal',
      }
    })
  const maxPct = Math.max(0, ...chartData.map((r) => r.utilization))
  const chartHeight = Math.max(220, chartData.length * 32 + 56)
  const subtitle =
    zeroBookedCount > 0
      ? `Booked hours as % of period capacity · ${String(zeroBookedCount)} with 0h hidden`
      : 'Booked hours as % of period capacity (over 100% highlighted red)'

  return (
    <DashboardChartCard
      title="Cleaner utilisation"
      subtitle={subtitle}
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
      emptyText="No cleaner hours booked in this period"
      height={chartHeight}
    >
      <Bar
        autoFit
        data={chartData}
        xField="cleaner"
        yField="utilization"
        colorField="band"
        height={chartHeight}
        theme={theme}
        style={{ maxWidth: 28 }}
        axis={{
          x: { title: false, labelAutoHide: false },
          y: { title: false, labelFormatter: formatPercentAxis },
        }}
        scale={{
          y: numericYScale(maxPct, 20),
          color: {
            domain: ['Normal', '85–100%', 'Over 100%'],
            range: [
              mode === 'dark' ? '#3fb8c9' : '#0b6b7a',
              '#fa8c16',
              mode === 'dark' ? '#ff4d4f' : '#cf1322',
            ],
          },
        }}
        legend={{ color: { position: 'top' } }}
        tooltip={{
          items: [
            (d: { utilization: number; bookedHours: number; capacityHours: number | null }) => ({
              name: 'Utilization',
              value:
                d.capacityHours === null
                  ? `${String(d.bookedHours)}h booked (no capacity set)`
                  : `${String(d.bookedHours)}h / ${String(d.capacityHours)}h (${String(d.utilization)}%)`,
            }),
          ],
        }}
      />
    </DashboardChartCard>
  )
}

function CancellationsChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const trend = resolveMonthlyTrendRange(window)
  const { data, isLoading, error } = useDashboardCancellationsByMonth(
    trend.dateFrom,
    trend.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const barData = rows.flatMap((row) => {
    const month = formatMonthLabel(row.month_start)
    return [
      { month, outcome: 'Rescheduled', count: row.rescheduled_count },
      { month, outcome: 'Not rescheduled', count: row.not_rescheduled_count },
    ]
  })
  const lineData = rows.map((row) => ({
    month: formatMonthLabel(row.month_start),
    rate: row.cancellation_rate,
    series: 'Cancel rate %',
  }))
  const maxCount = Math.max(0, ...rows.map((r) => r.rescheduled_count + r.not_rescheduled_count))
  const maxRate = Math.max(0, ...rows.map((r) => r.cancellation_rate))
  const countYScale = integerYScale(maxCount, 2)
  const rateYScale = { ...numericYScale(maxRate, 10), key: 'rateScale', independent: false }
  const hasAny = rows.some(
    (r) => r.rescheduled_count > 0 || r.not_rescheduled_count > 0 || r.cancellation_rate > 0,
  )
  const reschedColor = mode === 'dark' ? '#3fb8c9' : '#0b6b7a'
  const lostColor = mode === 'dark' ? '#ff4d4f' : '#cf1322'
  const rateColor = mode === 'dark' ? '#ffa940' : '#fa8c16'
  const subtitle = trend.isTrailingSixMonths
    ? '6-month trend · Rescheduled vs lost (% of total jobs in month)'
    : 'Rescheduled vs lost cancellations (% of total jobs in month)'

  return (
    <DashboardChartCard
      title="Cancellations per month"
      subtitle={subtitle}
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
      emptyText="No cancellations in this period"
    >
      <DualAxes
        autoFit
        xField="month"
        height={240}
        theme={theme}
        legend={{ color: { position: 'top', itemMarker: 'circle' } }}
        scale={{
          color: {
            domain: ['Rescheduled', 'Not rescheduled', 'Cancel rate %'],
            range: [reschedColor, lostColor, rateColor],
          },
        }}
        children={[
          {
            data: barData,
            type: 'interval',
            yField: 'count',
            colorField: 'outcome',
            transform: [{ type: 'stackY' }],
            style: {
              maxWidth: 44,
              fill: (d: { outcome: string }) =>
                d.outcome === 'Rescheduled' ? reschedColor : lostColor,
            },
            scale: { y: countYScale },
            axis: { x: { title: false }, y: { title: false, tick: true } },
          },
          {
            data: lineData,
            type: 'line',
            yField: 'rate',
            colorField: 'series',
            shapeField: 'smooth',
            scale: { y: rateYScale },
            axis: {
              y: { position: 'right', title: false, tick: true, labelFormatter: formatPercentAxis },
            },
            style: { stroke: rateColor, lineWidth: 2 },
            tooltip: {
              items: [
                (d: { rate: number }) => ({
                  name: 'Cancel rate %',
                  value: `${String(d.rate)}%`,
                  color: rateColor,
                }),
              ],
            },
          },
          {
            data: lineData,
            type: 'point',
            yField: 'rate',
            colorField: 'series',
            shapeField: 'circle',
            sizeField: 4,
            scale: { y: rateYScale },
            axis: {
              y: { position: 'right', title: false, tick: true, labelFormatter: formatPercentAxis },
            },
            style: { fill: rateColor, stroke: rateColor },
            tooltip: false,
          },
        ]}
      />
    </DashboardChartCard>
  )
}

/** Renders the 6 core Operations & cash-flow charts in balanced 2-column rows. */
export function DashboardPulseCharts({ window, timeZone }: Props) {
  const mode = useResolvedTheme()

  return (
    <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
      <Col xs={24} lg={12}>
        <JobsWeekChart timeZone={timeZone} mode={mode} />
      </Col>
      <Col xs={24} lg={12}>
        <InvoicedVsCollectedChart window={window} mode={mode} />
      </Col>
      <Col xs={24} lg={12}>
        <BookedHoursChart timeZone={timeZone} mode={mode} />
      </Col>
      <Col xs={24} lg={12}>
        <ReceivablesAgingChart timeZone={timeZone} mode={mode} />
      </Col>
      <Col xs={24} lg={12}>
        <CleanerUtilizationChart window={window} timeZone={timeZone} mode={mode} />
      </Col>
      <Col xs={24} lg={12}>
        <CancellationsChart window={window} timeZone={timeZone} mode={mode} />
      </Col>
    </Row>
  )
}
