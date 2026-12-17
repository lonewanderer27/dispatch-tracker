import { Flex } from 'antd'
import { Link } from 'react-router'
import { invoiceJobLabel, type InvoiceListJob } from '@/features/invoices/utils/invoiceJobLabel'

/** How many job links a list cell shows before "+N more". */
const MAX_JOB_LINKS = 3

interface Props {
  invoiceId: string
  /** The jobs the invoice covers, oldest first. */
  jobs: InvoiceListJob[]
  /** Name each job's client (a company-billed invoice). */
  showClient: boolean
  timeZone: string
}

/**
 * The cleaning jobs of one invoice in the Invoices list, one link per line to the job's view page.
 * After three, a "+N more" link opens the invoice, which lists them all. No jobs shows a dash.
 */
export function InvoiceJobLinks({ invoiceId, jobs, showClient, timeZone }: Props) {
  if (jobs.length === 0) return <>-</>
  const shown = jobs.slice(0, MAX_JOB_LINKS)
  const hidden = jobs.length - shown.length
  return (
    <Flex vertical gap={2}>
      {shown.map((job) => (
        <Link key={job.id} to={`/cleaning-jobs/show/${job.id}`}>
          {invoiceJobLabel(job, timeZone, showClient)}
        </Link>
      ))}
      {hidden > 0 ? (
        <Link to={`/invoices/show/${invoiceId}`}>{`+${String(hidden)} more`}</Link>
      ) : null}
    </Flex>
  )
}
