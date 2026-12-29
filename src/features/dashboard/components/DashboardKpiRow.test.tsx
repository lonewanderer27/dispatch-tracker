import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { DashboardKpiRow } from '@/features/dashboard/components/DashboardKpiRow'

const useDashboardKpis = vi.fn()
vi.mock('@/features/dashboard/hooks/useDashboardKpis', () => ({
  useDashboardKpis: (...args: unknown[]) => useDashboardKpis(...args) as unknown,
}))

const WINDOW = {
  dateFrom: '2026-12-01',
  dateTo: '2026-12-31',
  prevFrom: '2026-10-31',
  prevTo: '2026-11-30',
}

describe('DashboardKpiRow', () => {
  it('renders all 6 KPI cards with formatted totals and drill-down links', () => {
    useDashboardKpis.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        prev_from: '2026-10-31',
        prev_to: '2026-11-30',
        invoiced_revenue: 1500,
        prev_invoiced_revenue: 1000,
        cash_collected: 900,
        prev_cash_collected: 1000,
        new_clients: 4,
        prev_new_clients: 2,
        outstanding_receivables: 600,
        overdue_receivables: 250,
        unbilled_revenue: 400,
        unbilled_job_count: 2,
      },
    })

    render(
      <MemoryRouter>
        <DashboardKpiRow window={WINDOW} timeZone="America/Edmonton" />
      </MemoryRouter>,
    )

    expect(screen.getByText('Invoiced revenue')).toBeInTheDocument()
    expect(screen.getByText('$1,500.00')).toBeInTheDocument()
    expect(screen.getByText('+50% vs previous')).toBeInTheDocument()
    expect(screen.getByText('2 Done jobs')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Unbilled revenue/i })).toHaveAttribute(
      'href',
      expect.stringContaining('payment=no_invoice'),
    )
  })
})
