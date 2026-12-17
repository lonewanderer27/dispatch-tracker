import { Tag } from 'antd'

interface Props {
  /** Who is billed: an individual client or a (subcontractor) company. */
  kind: 'client' | 'company'
}

/** A small tag saying whether the invoice is billed to a client or a company. */
export function BillToKind({ kind }: Props) {
  return <Tag bordered={false}>{kind === 'client' ? 'Client' : 'Company'}</Tag>
}
