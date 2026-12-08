import { Space, Tag } from 'antd'

interface Props {
  name: string | null | undefined
  /** Who is billed: an individual client or a (subcontractor) company. */
  kind: 'client' | 'company'
}

/** The bill-to name with a small tag saying whether it is a client or a company. */
export function BillToName({ name, kind }: Props) {
  return (
    <Space size={4}>
      <span>{name ?? '-'}</span>
      <Tag bordered={false}>{kind === 'client' ? 'Client' : 'Company'}</Tag>
    </Space>
  )
}
