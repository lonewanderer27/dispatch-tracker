import dayjs from 'dayjs'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })

/** An amount the database computed, in Canadian dollars, for example "$1,234.50". */
export function formatCad(amount: number): string {
  return CAD.format(amount)
}

/**
 * An invoice date (a plain `YYYY-MM-DD` date, no time zone) written out, for example "Dec 1, 2026".
 * A missing date gives "-".
 */
export function formatInvoiceDate(date: string | null | undefined): string {
  return date ? dayjs(date).format('MMM D, YYYY') : '-'
}
