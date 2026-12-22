import type { InvoiceQuery } from '@/features/invoices/utils/invoiceQuery'

/** Cached list pages stay fresh for 30 seconds, as on the Clients list. */
export const INVOICE_LIST_STALE_TIME_MS = 30_000

/**
 * React Query keys of the invoices feature. Every key starts with `invoiceKeys.all`, so a save, a
 * status change or a conflict invalidates `invoiceKeys.all` and every invoice screen reloads.
 */
export const invoiceKeys = {
  all: ['invoices'] as const,
  list: (query: InvoiceQuery) => [...invoiceKeys.all, 'list', query] as const,
  detail: (id: string) => [...invoiceKeys.all, 'detail', id] as const,
  payments: (id: string) => [...invoiceKeys.all, 'payments', id] as const,
  render: (body: unknown) => [...invoiceKeys.all, 'render', body] as const,
  templates: (companyId: string, billToCompanyId?: string) =>
    [...invoiceKeys.all, 'templates', companyId, billToCompanyId ?? null] as const,
  billing: (companyId: string) => [...invoiceKeys.all, 'billing', companyId] as const,
  clientJob: (clientId: string) => [...invoiceKeys.all, 'client-job', clientId] as const,
  jobOptions: (
    billToKind: string,
    clientId: string | undefined,
    billToCompanyId: string | undefined,
    selectedIds: readonly string[],
  ) =>
    [
      ...invoiceKeys.all,
      'job-options',
      billToKind,
      clientId,
      billToCompanyId,
      selectedIds,
    ] as const,
}
