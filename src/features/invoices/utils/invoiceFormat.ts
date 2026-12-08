import dayjs, { type Dayjs } from 'dayjs'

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

/** A picked day as the plain date the database stores, `YYYY-MM-DD`. */
export function toIsoDate(day: Dayjs): string {
  return day.format('YYYY-MM-DD')
}

/** True for a day after today: a paid date cannot be in the future. */
export function isAfterToday(day: Dayjs): boolean {
  return day.isAfter(dayjs(), 'day')
}
