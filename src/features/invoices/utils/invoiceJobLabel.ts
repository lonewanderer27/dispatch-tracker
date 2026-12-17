/** One cleaning job an invoice covers, as get_invoices returns it in `linked_jobs`. */
export interface InvoiceListJob {
  id: string
  /** The job's timestamptz. */
  schedule: string
  client_name: string
}

/** The day of a job in the given IANA time zone, for example `Dec 1, 2026`. */
export function formatJobDate(schedule: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(schedule))
}

/**
 * The link text of a job in the Invoices list: its day, plus its client when asked (a
 * company-billed invoice can cover jobs of several clients).
 */
export function invoiceJobLabel(
  job: InvoiceListJob,
  timeZone: string,
  showClient: boolean,
): string {
  const day = formatJobDate(job.schedule, timeZone)
  return showClient ? `${day} — ${job.client_name}` : day
}
