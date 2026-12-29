import { describe, expect, it } from 'vitest'
import { DASHBOARD_LINKS } from '@/features/dashboard/utils/dashboardLinks'

describe('DASHBOARD_LINKS', () => {
  it('builds valid drill-down URLs for jobs and invoices', () => {
    expect(DASHBOARD_LINKS.cleaningJobShow('j1')).toBe('/cleaning-jobs/show/j1')
    expect(DASHBOARD_LINKS.doneNotInvoicedJobs).toContain('payment=no_invoice')
    expect(DASHBOARD_LINKS.cancelledJobs).toContain('10000000-0000-0000-0000-000000000005')
    expect(DASHBOARD_LINKS.openReceivablesInvoices).toContain(
      '20000000-0000-0000-0000-000000000005',
    )
  })
})
