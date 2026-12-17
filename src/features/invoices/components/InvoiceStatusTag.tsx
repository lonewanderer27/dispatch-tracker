import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { invoiceStatus } from '@/features/invoices/utils/invoiceStatus'

interface Props {
  statusId: string
}

/** The invoice's status as a pill: Draft grey, Sent blue, Paid green, Void red. */
export function InvoiceStatusTag({ statusId }: Props) {
  const status = invoiceStatus(statusId)
  return <ColorMotifTag motif={status?.motif}>{status?.name ?? 'Unknown'}</ColorMotifTag>
}
