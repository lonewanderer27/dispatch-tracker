import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DashboardBreakdownCharts } from '@/features/dashboard/components/DashboardBreakdownCharts'

vi.mock('@ant-design/charts', () => ({
  Bar: (p: { xField: string }) => <div data-testid="chart-bar" data-x={p.xField} />,
  Column: (p: { xField: string }) => <div data-testid="chart-column" data-x={p.xField} />,
  Line: (p: { xField: string }) => <div data-testid="chart-line" data-x={p.xField} />,
  Pie: (p: { angleField: string }) => <div data-testid="chart-pie" data-angle={p.angleField} />,
}))
vi.mock('@/shared/theme/useResolvedTheme', () => ({ useResolvedTheme: () => 'light' }))
vi.mock('@/features/dashboard/hooks/useDashboardRevenueByCompany', () => ({
  useDashboardRevenueByCompany: () => ({
    isLoading: false,
    error: null,
    data: [
      { company_id: null, company_name: 'Direct clients', color_motif: 'default', revenue: 500 },
    ],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardPaymentMethodMix', () => ({
  useDashboardPaymentMethodMix: () => ({
    isLoading: false,
    error: null,
    data: [{ payment_method: 'E-transfer', amount: 800, payment_count: 2 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardJobsByCleaningType', () => ({
  useDashboardJobsByCleaningType: () => ({
    isLoading: false,
    error: null,
    data: [{ cleaning_type_id: 't1', type_name: 'Regular', color_motif: 'lime', job_count: 8 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardRecurringVsOneOff', () => ({
  useDashboardRecurringVsOneOff: () => ({
    isLoading: false,
    error: null,
    data: [{ category: 'Weekly', color_motif: 'blue', sort_order: 1, job_count: 6 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardDaysToPayAndInvoice', () => ({
  useDashboardDaysToPayAndInvoice: () => ({
    isLoading: false,
    error: null,
    data: [{ month_start: '2026-12-01', avg_days_to_pay: 4, avg_days_to_invoice: 2 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardLostVsSavedRevenue', () => ({
  useDashboardLostVsSavedRevenue: () => ({
    isLoading: false,
    error: null,
    data: [{ month_start: '2026-12-01', saved_revenue: 150, lost_revenue: 100 }],
  }),
}))

const WINDOW = {
  dateFrom: '2026-12-01',
  dateTo: '2026-12-31',
  prevFrom: '2026-11-01',
  prevTo: '2026-11-30',
}

describe('DashboardBreakdownCharts', () => {
  it('stays collapsed by default and reveals all 6 breakdown & trend charts on expand', async () => {
    render(<DashboardBreakdownCharts window={WINDOW} timeZone="America/Edmonton" />)

    expect(screen.queryByText('Revenue by bill-to company')).not.toBeInTheDocument()

    await userEvent.click(screen.getByText('Business breakdowns & trends (6 charts)'))

    expect(screen.getByText('Revenue by bill-to company')).toBeInTheDocument()
    expect(screen.getByText('Payment method mix')).toBeInTheDocument()
    expect(screen.getByText('Jobs by cleaning type')).toBeInTheDocument()
    expect(screen.getByText('Recurring vs one-off jobs')).toBeInTheDocument()
    expect(screen.getByText('Days to pay and days to invoice')).toBeInTheDocument()
    expect(screen.getByText('Lost vs saved revenue from cancellations')).toBeInTheDocument()
  })
})
