import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DashboardPulseCharts } from '@/features/dashboard/components/DashboardPulseCharts'

vi.mock('@ant-design/charts', () => ({
  Column: (p: { xField: string }) => <div data-testid="chart-column" data-x={p.xField} />,
  Bar: (p: { xField: string }) => <div data-testid="chart-bar" data-x={p.xField} />,
  Area: (p: { xField: string }) => <div data-testid="chart-area" data-x={p.xField} />,
  DualAxes: (p: { xField: string }) => <div data-testid="chart-dual" data-x={p.xField} />,
}))
vi.mock('@/shared/theme/useResolvedTheme', () => ({ useResolvedTheme: () => 'light' }))
vi.mock('@/features/dashboard/hooks/useDashboardJobsWeekByStatus', () => ({
  useDashboardJobsWeekByStatus: () => ({
    isLoading: false,
    error: null,
    data: [
      {
        day: '2026-12-28',
        status_id: 's1',
        status_name: 'Booked',
        color_motif: 'blue',
        sort_order: 1,
        job_count: 2,
      },
    ],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardInvoicedVsCollected', () => ({
  useDashboardInvoicedVsCollected: () => ({
    isLoading: false,
    error: null,
    data: [{ month_start: '2026-12-01', invoiced_amount: 1000, collected_amount: 800 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardBookedHoursVsCapacity', () => ({
  useDashboardBookedHoursVsCapacity: () => ({
    isLoading: false,
    error: null,
    data: [{ day: '2026-12-29', booked_hours: 12, capacity_hours: 40 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardReceivablesAging', () => ({
  useDashboardReceivablesAging: () => ({
    isLoading: false,
    error: null,
    data: [{ bucket: 'Not due', sort_order: 1, amount: 400, invoice_count: 1 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardCleanerUtilization', () => ({
  useDashboardCleanerUtilization: () => ({
    isLoading: false,
    error: null,
    data: [
      {
        cleaner_id: 'c1',
        cleaner_name: 'Aimee Calloway',
        booked_hours: 45,
        capacity_hours: 40,
        utilization_percent: 112.5,
      },
      {
        cleaner_id: 'c2',
        cleaner_name: 'Samira Hollis',
        booked_hours: 0,
        capacity_hours: 40,
        utilization_percent: 0,
      },
    ],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardCancellationsByMonth', () => ({
  useDashboardCancellationsByMonth: () => ({
    isLoading: false,
    error: null,
    data: [
      {
        month_start: '2026-12-01',
        rescheduled_count: 1,
        not_rescheduled_count: 1,
        cancellation_rate: 8.5,
      },
    ],
  }),
}))

const WINDOW = {
  dateFrom: '2026-12-01',
  dateTo: '2026-12-31',
  prevFrom: '2026-11-01',
  prevTo: '2026-11-30',
}

describe('DashboardPulseCharts', () => {
  it('renders all 6 core operations & cash-flow charts and notes hidden 0h cleaners', () => {
    render(<DashboardPulseCharts window={WINDOW} timeZone="America/Edmonton" />)

    expect(screen.getByText('Jobs this week by status')).toBeInTheDocument()
    expect(screen.getByText('Invoiced vs collected per month')).toBeInTheDocument()
    expect(screen.getByText('Booked hours vs capacity (next 14 days)')).toBeInTheDocument()
    expect(screen.getByText('Receivables aging')).toBeInTheDocument()
    expect(screen.getByText('Cleaner utilisation')).toBeInTheDocument()
    expect(screen.getByText(/1 with 0h hidden/)).toBeInTheDocument()
    expect(screen.getByText('Cancellations per month')).toBeInTheDocument()
  })
})
