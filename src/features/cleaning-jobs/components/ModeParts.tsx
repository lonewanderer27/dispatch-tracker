import { SwapOutlined } from '@ant-design/icons'
import { Button, Col, Divider, Flex, Typography } from 'antd'

/** The heading of a section that is in a typed-in mode, with a button to pick an existing record. */
export function ModeHeader({
  title,
  description,
  actionLabel,
  onAction,
  top,
}: {
  title: string
  description: string
  actionLabel: string
  onAction: () => void
  /** The top-level section (new client) gets a larger title and a divider below. */
  top?: boolean
}) {
  return (
    <Col span={24}>
      <Flex justify="space-between" align="center" wrap gap={8}>
        <Flex vertical gap={2} style={{ minWidth: 0 }}>
          {/* A real heading, so a screen reader can jump between the sections. */}
          <Typography.Title level={5} style={{ margin: 0 }}>
            {title}
          </Typography.Title>
          <Typography.Text type="secondary">{description}</Typography.Text>
        </Flex>
        <Button size="small" icon={<SwapOutlined />} onClick={onAction}>
          {actionLabel}
        </Button>
      </Flex>
      {top ? <Divider style={{ margin: '12px 0 4px' }} /> : null}
    </Col>
  )
}
