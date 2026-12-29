import { Alert, Card, Col, Row, Skeleton, Statistic, Tag, Tooltip, Typography } from 'antd'
import { Link } from 'react-router'
import { useDashboardKpis } from '@/features/dashboard/hooks/useDashboardKpis'
import { formatPercentDelta } from '@/features/dashboard/utils/dashboardFormat'
import { DASHBOARD_LINKS } from '@/features/dashboard/utils/dashboardLinks'
import type { ResolvedDateWindow } from '@/features/dashboard/utils/dashboardPeriod'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'

interface Props {
  window: ResolvedDateWindow
  timeZone: string
}

interface KpiCardSpec {
  key: string
  title: string
  tooltip?: string
  value: string
  valueColor?: string
  badge: string
  badgeColor?: string
  delta?: { label: string; direction: 'up' | 'down' | 'flat' }
  footer?: string
  to: string
}

function deltaColor(direction: 'up' | 'down' | 'flat'): string | undefined {
  if (direction === 'up') return 'var(--ant-color-success, #0b6b7a)'
  if (direction === 'down') return 'var(--ant-color-error, #b3260b)'
  return undefined
}

const BADGE_STYLE = {
  marginInlineEnd: 0,
  flexShrink: 0,
  fontSize: 10,
  lineHeight: '16px',
  paddingInline: 5,
} as const

/** Top row of 6 KPI cards: 3 period-filtered with previous-period deltas + 3 live snapshots. */
export function DashboardKpiRow({ window, timeZone }: Props) {
  const { data, isLoading, error } = useDashboardKpis(window.dateFrom, window.dateTo, timeZone)

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Could not load dashboard KPIs"
        description={error.message}
        style={{ marginBottom: 16 }}
      />
    )
  }

  if (isLoading || !data) {
    return (
      <Row gutter={[12, 12]} style={{ marginBottom: 24 }}>
        {Array.from({ length: 6 }).map((_, idx) => (
          <Col key={idx} xs={24} sm={12} lg={8} xl={4}>
            <Card size="small">
              <Skeleton active paragraph={{ rows: 1 }} />
            </Card>
          </Col>
        ))}
      </Row>
    )
  }

  const cards: KpiCardSpec[] = [
    {
      key: 'invoiced',
      title: 'Invoiced revenue',
      tooltip: 'Pre-tax invoice subtotal (excludes Draft & Void)',
      value: formatCad(data.invoiced_revenue),
      badge: 'Period',
      delta: formatPercentDelta(data.invoiced_revenue, data.prev_invoiced_revenue),
      to: DASHBOARD_LINKS.invoicesList,
    },
    {
      key: 'collected',
      title: 'Cash collected',
      tooltip: 'Total cash payments received (includes GST & tips)',
      value: formatCad(data.cash_collected),
      badge: 'Period',
      delta: formatPercentDelta(data.cash_collected, data.prev_cash_collected),
      to: DASHBOARD_LINKS.invoicesList,
    },
    {
      key: 'new-clients',
      title: 'New clients',
      value: String(data.new_clients),
      badge: 'Period',
      delta: formatPercentDelta(data.new_clients, data.prev_new_clients),
      to: DASHBOARD_LINKS.clientsList,
    },
    {
      key: 'outstanding',
      title: 'Outstanding receivables',
      value: formatCad(data.outstanding_receivables),
      badge: 'Snapshot',
      badgeColor: 'blue',
      footer: 'Sent & Partially Paid',
      to: DASHBOARD_LINKS.openReceivablesInvoices,
    },
    {
      key: 'overdue',
      title: 'Overdue receivables',
      value: formatCad(data.overdue_receivables),
      valueColor: data.overdue_receivables > 0 ? 'var(--ant-color-error, #b3260b)' : undefined,
      badge: 'Snapshot',
      badgeColor: 'blue',
      footer: 'Past due date',
      to: DASHBOARD_LINKS.openReceivablesInvoices,
    },
    {
      key: 'unbilled',
      title: 'Unbilled revenue',
      value: formatCad(data.unbilled_revenue),
      badge: 'Snapshot',
      badgeColor: 'blue',
      footer: `${String(data.unbilled_job_count)} Done ${data.unbilled_job_count === 1 ? 'job' : 'jobs'}`,
      to: DASHBOARD_LINKS.doneNotInvoicedJobs,
    },
  ]

  return (
    <Row gutter={[12, 12]} style={{ marginBottom: 24 }}>
      {cards.map((card) => (
        <Col key={card.key} xs={24} sm={12} lg={8} xl={4}>
          <Link to={card.to} style={{ display: 'block', height: '100%' }}>
            <Card
              size="small"
              hoverable
              style={{ height: '100%' }}
              styles={{
                body: {
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                },
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 6,
                  marginBottom: 8,
                }}
              >
                <Typography.Text type="secondary" style={{ fontSize: 12, lineHeight: '17px' }}>
                  {card.tooltip ? <Tooltip title={card.tooltip}>{card.title}</Tooltip> : card.title}
                </Typography.Text>
                <Tag bordered={false} color={card.badgeColor} style={BADGE_STYLE}>
                  {card.badge}
                </Tag>
              </div>
              <div>
                <Statistic
                  value={card.value}
                  valueStyle={{ fontSize: 20, fontWeight: 700, color: card.valueColor }}
                />
                {card.delta ? (
                  <Typography.Text
                    style={{
                      fontSize: 12,
                      color: deltaColor(card.delta.direction),
                    }}
                  >
                    {card.delta.label.includes(' vs ')
                      ? card.delta.label
                      : `${card.delta.label} vs previous`}
                  </Typography.Text>
                ) : (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {card.footer}
                  </Typography.Text>
                )}
              </div>
            </Card>
          </Link>
        </Col>
      ))}
    </Row>
  )
}
