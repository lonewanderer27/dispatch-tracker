import { Alert, Badge, Card, Col, Empty, Flex, Row, Skeleton, Tag, Typography } from 'antd'
import { Link } from 'react-router'
import { useDashboardWorklists } from '@/features/dashboard/hooks/useDashboardWorklists'
import { DASHBOARD_LINKS } from '@/features/dashboard/utils/dashboardLinks'
import { toColorMotif } from '@/shared/color-motif/colorMotif'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { formatSchedule } from '@/shared/time-zone/timeZone'

interface Props {
  timeZone: string
}

/** 4 live Operations action-queue cards with item links to CleaningJobShow and list drill-downs. */
export function DashboardWorklists({ timeZone }: Props) {
  const { data, isLoading, error } = useDashboardWorklists(timeZone, 5)

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Could not load operations worklists"
        description={error.message}
        style={{ marginBottom: 16 }}
      />
    )
  }

  if (isLoading || !data) {
    return (
      <Row gutter={[12, 12]} style={{ marginBottom: 24 }}>
        {Array.from({ length: 4 }).map((_, idx) => (
          <Col key={idx} xs={24} md={12} xl={6}>
            <Card size="small">
              <Skeleton active paragraph={{ rows: 3 }} />
            </Card>
          </Col>
        ))}
      </Row>
    )
  }

  return (
    <Row gutter={[12, 12]} style={{ marginBottom: 24 }}>
      <Col xs={24} md={12} xl={6}>
        <Card
          size="small"
          title="Understaffed upcoming"
          extra={
            <Flex gap={8} align="center">
              <Badge count={data.understaffed_count} showZero color="#fa8c16" />
              <Link to={DASHBOARD_LINKS.understaffedJobs}>View all</Link>
            </Flex>
          }
          style={{ height: '100%' }}
        >
          {data.understaffed_items.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="All upcoming jobs staffed" />
          ) : (
            <Flex vertical gap={8}>
              {data.understaffed_items.map((item) => (
                <Flex key={item.id} justify="space-between" gap={8} align="baseline">
                  <div style={{ minWidth: 0 }}>
                    <Link to={DASHBOARD_LINKS.cleaningJobShow(item.id)}>
                      <Typography.Text strong ellipsis style={{ display: 'block' }}>
                        {item.client_name}
                      </Typography.Text>
                    </Link>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {formatSchedule(item.schedule, timeZone)}
                    </Typography.Text>
                  </div>
                  <Tag color="orange" style={{ marginInlineEnd: 0 }}>
                    {item.assigned_count}/{item.cleaners_needed}
                  </Tag>
                </Flex>
              ))}
            </Flex>
          )}
        </Card>
      </Col>

      <Col xs={24} md={12} xl={6}>
        <Card
          size="small"
          title="Past jobs not Done"
          extra={
            <Flex gap={8} align="center">
              <Badge count={data.past_not_done_count} showZero color="#cf1322" />
              <Link to={DASHBOARD_LINKS.pastNotDoneJobs}>View all</Link>
            </Flex>
          }
          style={{ height: '100%' }}
        >
          {data.past_not_done_items.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No overdue open jobs" />
          ) : (
            <Flex vertical gap={8}>
              {data.past_not_done_items.map((item) => (
                <Flex key={item.id} justify="space-between" gap={8} align="baseline">
                  <div style={{ minWidth: 0 }}>
                    <Link to={DASHBOARD_LINKS.cleaningJobShow(item.id)}>
                      <Typography.Text strong ellipsis style={{ display: 'block' }}>
                        {item.client_name}
                      </Typography.Text>
                    </Link>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {formatSchedule(item.schedule, timeZone)}
                    </Typography.Text>
                  </div>
                  <Tag color={toColorMotif(item.status_color)} style={{ marginInlineEnd: 0 }}>
                    {item.status_name}
                  </Tag>
                </Flex>
              ))}
            </Flex>
          )}
        </Card>
      </Col>

      <Col xs={24} md={12} xl={6}>
        <Card
          size="small"
          title="Done, No Invoice"
          extra={
            <Flex gap={8} align="center">
              <Badge count={data.done_not_invoiced_count} showZero color="#0b6b7a" />
              <Link to={DASHBOARD_LINKS.doneNotInvoicedJobs}>View all</Link>
            </Flex>
          }
          style={{ height: '100%' }}
        >
          {data.done_not_invoiced_items.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="All Done jobs invoiced" />
          ) : (
            <Flex vertical gap={8}>
              {data.done_not_invoiced_items.map((item) => (
                <Flex key={item.id} justify="space-between" gap={8} align="baseline">
                  <div style={{ minWidth: 0 }}>
                    <Link to={DASHBOARD_LINKS.cleaningJobShow(item.id)}>
                      <Typography.Text strong ellipsis style={{ display: 'block' }}>
                        {item.client_name}
                      </Typography.Text>
                    </Link>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {formatSchedule(item.schedule, timeZone)}
                    </Typography.Text>
                  </div>
                  <Typography.Text strong>{formatCad(item.total_rate)}</Typography.Text>
                </Flex>
              ))}
            </Flex>
          )}
        </Card>
      </Col>

      <Col xs={24} md={12} xl={6}>
        <Card
          size="small"
          title="Cancelled, not rescheduled"
          extra={
            <Flex gap={8} align="center">
              <Badge count={data.cancelled_not_rescheduled_count} showZero color="#cf1322" />
              <Link to={DASHBOARD_LINKS.cancelledJobs}>View all</Link>
            </Flex>
          }
          style={{ height: '100%' }}
        >
          {data.cancelled_not_rescheduled_items.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="No un-rescheduled cancellations"
            />
          ) : (
            <Flex vertical gap={8}>
              {data.cancelled_not_rescheduled_items.map((item) => (
                <Flex key={item.id} justify="space-between" gap={8} align="baseline">
                  <div style={{ minWidth: 0 }}>
                    <Link to={DASHBOARD_LINKS.cleaningJobShow(item.id)}>
                      <Typography.Text strong ellipsis style={{ display: 'block' }}>
                        {item.client_name}
                      </Typography.Text>
                    </Link>
                    <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                      {formatSchedule(item.schedule, timeZone)}
                    </Typography.Text>
                    {item.cancellation_reason && (
                      <Typography.Text type="secondary" style={{ fontSize: 12 }} ellipsis>
                        {item.cancellation_reason}
                      </Typography.Text>
                    )}
                  </div>
                  <Typography.Text type="secondary">{formatCad(item.total_rate)}</Typography.Text>
                </Flex>
              ))}
            </Flex>
          )}
        </Card>
      </Col>
    </Row>
  )
}
