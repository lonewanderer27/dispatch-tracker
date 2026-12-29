import { RightOutlined } from '@ant-design/icons'
import { Bar, Column, Line, Pie } from '@ant-design/charts'
import { Card, Col, Flex, Row, Typography } from 'antd'
import { useState } from 'react'
import { DashboardChartCard } from '@/features/dashboard/components/DashboardChartCard'
import { useDashboardDaysToPayAndInvoice } from '@/features/dashboard/hooks/useDashboardDaysToPayAndInvoice'
import { useDashboardJobsByCleaningType } from '@/features/dashboard/hooks/useDashboardJobsByCleaningType'
import { useDashboardLostVsSavedRevenue } from '@/features/dashboard/hooks/useDashboardLostVsSavedRevenue'
import { useDashboardPaymentMethodMix } from '@/features/dashboard/hooks/useDashboardPaymentMethodMix'
import { useDashboardRecurringVsOneOff } from '@/features/dashboard/hooks/useDashboardRecurringVsOneOff'
import { useDashboardRevenueByCompany } from '@/features/dashboard/hooks/useDashboardRevenueByCompany'
import { numericYScale } from '@/features/dashboard/utils/chartScale'
import {
  formatCurrencyAxis,
  formatDaysAxis,
  formatMonthLabel,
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

function RevenueByCompanyChart({
  window,
  mode,
  enabled,
}: {
  window: ResolvedDateWindow
  mode: 'light' | 'dark'
  enabled: boolean
}) {
  const { data, isLoading, error } = useDashboardRevenueByCompany(
    window.dateFrom,
    window.dateTo,
    enabled,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    company: row.company_name,
    revenue: row.revenue,
    motif: row.color_motif,
  }))
  const maxRevenue = Math.max(0, ...chartData.map((r) => r.revenue))

  return (
    <DashboardChartCard
      title="Revenue by bill-to company"
      subtitle="Pre-tax invoiced subtotal across parent companies and direct clients"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Bar
        autoFit
        data={chartData}
        xField="company"
        yField="revenue"
        colorField="company"
        height={240}
        paddingRight={20}
        theme={theme}
        style={{ maxWidth: 32 }}
        axis={{
          x: { title: false, labelAutoHide: false },
          y: { title: false, labelAutoRotate: false, labelFormatter: formatCurrencyAxis },
        }}
        scale={{
          y: numericYScale(maxRevenue, 100),
          color: {
            domain: chartData.map((r) => r.company),
            range: chartData.map((r) => motifHex(r.motif, mode)),
          },
        }}
        legend={false}
      />
    </DashboardChartCard>
  )
}

function PaymentMethodMixChart({
  window,
  mode,
  enabled,
}: {
  window: ResolvedDateWindow
  mode: 'light' | 'dark'
  enabled: boolean
}) {
  const { data, isLoading, error } = useDashboardPaymentMethodMix(
    window.dateFrom,
    window.dateTo,
    enabled,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    method: row.payment_method,
    amount: row.amount,
  }))
  const maxAmount = Math.max(0, ...chartData.map((r) => r.amount))

  return (
    <DashboardChartCard
      title="Payment method mix"
      subtitle="Cash collected (incl. GST & tip) by payment method"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Bar
        autoFit
        data={chartData}
        xField="method"
        yField="amount"
        colorField="method"
        height={240}
        paddingRight={20}
        theme={theme}
        style={{ maxWidth: 32 }}
        axis={{
          x: { title: false, labelAutoHide: false },
          y: { title: false, labelAutoRotate: false, labelFormatter: formatCurrencyAxis },
        }}
        scale={{
          y: numericYScale(maxAmount, 100),
          color: {
            range: [mode === 'dark' ? '#3fb8c9' : '#0b6b7a', '#2f54eb', '#722ed1', '#fa8c16'],
          },
        }}
        legend={false}
      />
    </DashboardChartCard>
  )
}

function JobsByTypeChart({
  window,
  timeZone,
  mode,
  enabled,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
  enabled: boolean
}) {
  const { data, isLoading, error } = useDashboardJobsByCleaningType(
    window.dateFrom,
    window.dateTo,
    timeZone,
    enabled,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    type: row.type_name,
    jobs: row.job_count,
    motif: row.color_motif,
  }))

  return (
    <DashboardChartCard
      title="Jobs by cleaning type"
      subtitle="Non-cancelled jobs scheduled in period (multi-type jobs count per type)"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Pie
        autoFit
        data={chartData}
        angleField="jobs"
        colorField="type"
        innerRadius={0.6}
        radius={0.85}
        height={240}
        theme={theme}
        label={{ text: 'jobs', style: { fontWeight: 600 } }}
        scale={{
          color: {
            domain: chartData.map((r) => r.type),
            range: chartData.map((r) => motifHex(r.motif, mode)),
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

function RecurringVsOneOffChart({
  window,
  timeZone,
  mode,
  enabled,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
  enabled: boolean
}) {
  const { data, isLoading, error } = useDashboardRecurringVsOneOff(
    window.dateFrom,
    window.dateTo,
    timeZone,
    enabled,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    category: row.category,
    jobs: row.job_count,
    motif: row.color_motif,
  }))

  return (
    <DashboardChartCard
      title="Recurring vs one-off jobs"
      subtitle="Non-cancelled jobs scheduled in period by recurrence cadence"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Pie
        autoFit
        data={chartData}
        angleField="jobs"
        colorField="category"
        innerRadius={0.6}
        radius={0.85}
        height={240}
        theme={theme}
        label={{ text: 'jobs', style: { fontWeight: 600 } }}
        scale={{
          color: {
            domain: chartData.map((r) => r.category),
            range: chartData.map((r) => motifHex(r.motif, mode)),
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

function DaysToPayAndInvoiceChart({
  window,
  timeZone,
  mode,
  enabled,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
  enabled: boolean
}) {
  const trend = resolveMonthlyTrendRange(window)
  const { data, isLoading, error } = useDashboardDaysToPayAndInvoice(
    trend.dateFrom,
    trend.dateTo,
    timeZone,
    enabled,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const monthDomain = rows.map((row) => formatMonthLabel(row.month_start))
  const chartData = rows.flatMap((row) => {
    const month = formatMonthLabel(row.month_start)
    const points: { month: string; metric: string; days: number }[] = []
    if (row.avg_days_to_pay !== null) {
      points.push({ month, metric: 'Days to pay (Sent → Paid)', days: row.avg_days_to_pay })
    }
    if (row.avg_days_to_invoice !== null) {
      points.push({ month, metric: 'Days to invoice (Done → Sent)', days: row.avg_days_to_invoice })
    }
    return points
  })
  const maxDays = Math.max(0, ...chartData.map((r) => r.days))
  const subtitle = trend.isTrailingSixMonths
    ? '6-month trend · Average days from Sent → Paid and Done → Sent'
    : 'Average days from Sent → Paid and Done → Sent'

  return (
    <DashboardChartCard
      title="Days to pay and days to invoice"
      subtitle={subtitle}
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
      emptyText="No turnaround history recorded in this period"
    >
      <Line
        autoFit
        data={chartData}
        xField="month"
        yField="days"
        colorField="metric"
        shapeField="smooth"
        point={{ shapeField: 'circle', sizeField: 4 }}
        height={240}
        theme={theme}
        axis={{
          x: { title: false, labelAutoHide: false },
          y: { title: false, labelFormatter: formatDaysAxis },
        }}
        scale={{
          x: { domain: monthDomain },
          y: numericYScale(maxDays, 5),
          color: {
            domain: ['Days to pay (Sent → Paid)', 'Days to invoice (Done → Sent)'],
            range: [
              mode === 'dark' ? '#597ef7' : '#2f54eb',
              mode === 'dark' ? '#3fb8c9' : '#0b6b7a',
            ],
          },
        }}
        legend={{ color: { position: 'top', itemMarker: 'circle' } }}
      />
    </DashboardChartCard>
  )
}

function LostVsSavedRevenueChart({
  window,
  timeZone,
  mode,
  enabled,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
  enabled: boolean
}) {
  const trend = resolveMonthlyTrendRange(window)
  const { data, isLoading, error } = useDashboardLostVsSavedRevenue(
    trend.dateFrom,
    trend.dateTo,
    timeZone,
    enabled,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const chartData = rows.flatMap((row) => {
    const month = formatMonthLabel(row.month_start)
    return [
      { month, outcome: 'Saved (rescheduled)', revenue: row.saved_revenue },
      { month, outcome: 'Lost', revenue: row.lost_revenue },
    ]
  })
  const maxRevenue = Math.max(0, ...rows.map((r) => r.saved_revenue + r.lost_revenue))
  const hasAny = rows.some((r) => r.saved_revenue > 0 || r.lost_revenue > 0)
  const subtitle = trend.isTrailingSixMonths
    ? '6-month trend · Cancelled job rates saved by rescheduling vs lost'
    : 'Cancelled job rates saved by rescheduling vs not rescheduled'

  return (
    <DashboardChartCard
      title="Lost vs saved revenue from cancellations"
      subtitle={subtitle}
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
      emptyText="No cancelled revenue in this period"
    >
      <Column
        autoFit
        data={chartData}
        xField="month"
        yField="revenue"
        colorField="outcome"
        stack
        height={240}
        theme={theme}
        style={{ maxWidth: 44 }}
        axis={{
          x: { title: false, labelAutoHide: false },
          y: { title: false, labelAutoRotate: false, labelFormatter: formatCurrencyAxis },
        }}
        scale={{
          y: numericYScale(maxRevenue, 100),
          color: {
            domain: ['Saved (rescheduled)', 'Lost'],
            range: [
              mode === 'dark' ? '#3fb8c9' : '#0b6b7a',
              mode === 'dark' ? '#ff4d4f' : '#cf1322',
            ],
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

/** Collapsible Business breakdowns & trends panel so daily view stays focused while keeping deep metrics one click away. */
export function DashboardBreakdownCharts({ window, timeZone }: Props) {
  const mode = useResolvedTheme()
  const [showTrends, setShowTrends] = useState(false)

  return (
    <div>
      <Card
        size="small"
        hoverable
        style={{ marginBottom: showTrends ? 16 : 0 }}
        styles={{ body: { padding: 0 } }}
      >
        <button
          type="button"
          aria-expanded={showTrends}
          onClick={() => {
            setShowTrends((prev) => !prev)
          }}
          style={{
            background: 'none',
            border: 'none',
            padding: '10px 14px',
            margin: 0,
            width: '100%',
            cursor: 'pointer',
            textAlign: 'left',
            color: 'inherit',
            display: 'block',
          }}
        >
          <Flex align="center" gap={8}>
            <RightOutlined rotate={showTrends ? 90 : 0} style={{ fontSize: 12 }} />
            <Typography.Text strong>Business breakdowns &amp; trends (6 charts)</Typography.Text>
          </Flex>
        </button>
      </Card>
      {showTrends && (
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}>
            <RevenueByCompanyChart window={window} mode={mode} enabled={showTrends} />
          </Col>
          <Col xs={24} lg={12}>
            <PaymentMethodMixChart window={window} mode={mode} enabled={showTrends} />
          </Col>
          <Col xs={24} lg={12}>
            <JobsByTypeChart window={window} timeZone={timeZone} mode={mode} enabled={showTrends} />
          </Col>
          <Col xs={24} lg={12}>
            <RecurringVsOneOffChart
              window={window}
              timeZone={timeZone}
              mode={mode}
              enabled={showTrends}
            />
          </Col>
          <Col xs={24} lg={12}>
            <DaysToPayAndInvoiceChart
              window={window}
              timeZone={timeZone}
              mode={mode}
              enabled={showTrends}
            />
          </Col>
          <Col xs={24} lg={12}>
            <LostVsSavedRevenueChart
              window={window}
              timeZone={timeZone}
              mode={mode}
              enabled={showTrends}
            />
          </Col>
        </Row>
      )}
    </div>
  )
}
