import dayjs, { type Dayjs } from 'dayjs'
export { formatCad, formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'

/** A picked day as the plain date the database stores, `YYYY-MM-DD`. */
export function toIsoDate(day: Dayjs): string {
  return day.format('YYYY-MM-DD')
}

/** True for a day after today: a paid date cannot be in the future. */
export function isAfterToday(day: Dayjs): boolean {
  return day.isAfter(dayjs(), 'day')
}
