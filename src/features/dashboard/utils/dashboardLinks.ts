import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'
import { PARTIALLY_PAID_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'

/** Drill-down URLs matching CleaningJobList and InvoiceList URL query contracts. */
export const DASHBOARD_LINKS = {
  cleaningJobShow: (id: string) => `/cleaning-jobs/show/${id}`,
  understaffedJobs: `/cleaning-jobs?status=${BOOKED_CLEANING_STATUS_ID},${CONFIRMED_CLEANING_STATUS_ID}`,
  pastNotDoneJobs: `/cleaning-jobs?status=${BOOKED_CLEANING_STATUS_ID},${CONFIRMED_CLEANING_STATUS_ID},${IN_PROGRESS_CLEANING_STATUS_ID}`,
  doneNotInvoicedJobs: `/cleaning-jobs?status=${DONE_CLEANING_STATUS_ID}&payment=no_invoice`,
  cancelledJobs: `/cleaning-jobs?status=${CANCELLED_CLEANING_STATUS_ID}`,
  openReceivablesInvoices: `/invoices?status=${SENT_STATUS_ID},${PARTIALLY_PAID_STATUS_ID}`,
  invoicesList: '/invoices',
  clientsList: '/clients',
} as const
