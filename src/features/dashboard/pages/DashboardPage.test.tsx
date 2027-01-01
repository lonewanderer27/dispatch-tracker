import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage'

vi.mock('@/features/dashboard/hooks/useDashboardUrlQuery', () => ({
  useDashboardUrlQuery: () => ({
    query: { period: 'this_month', dateFrom: null, dateTo: null },
    window: {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      prevFrom: '2026-10-31',
      prevTo: '2026-11-30',
    },
    timeZone: 'America/Edmonton',
    setQuery: vi.fn(),
  }),
}))
vi.mock('@/features/dashboard/components/DashboardKpiRow', () => ({
  DashboardKpiRow: () => <div data-testid="kpi-row" />,
}))
vi.mock('@/features/dashboard/components/DashboardWorklists', () => ({
  DashboardWorklists: () => <div data-testid="worklists" />,
}))
vi.mock('@/features/dashboard/components/DashboardPulseCharts', () => ({
  DashboardPulseCharts: () => <div data-testid="pulse-charts" />,
}))
vi.mock('@/features/dashboard/components/DashboardBreakdownCharts', () => ({
  DashboardBreakdownCharts: () => <div data-testid="breakdown-charts" />,
}))

describe('DashboardPage', () => {
  it('renders one unified dashboard with period filter, KPIs, worklists and charts', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )

    expect(screen.getByText(/Comparing Dec 1, 2026/)).toBeInTheDocument()
    expect(screen.getByTestId('kpi-row')).toBeInTheDocument()
    expect(screen.getByText('Action queue')).toBeInTheDocument()
    expect(screen.getByTestId('worklists')).toBeInTheDocument()
    expect(screen.getByText(/Operations & cash flow/)).toBeInTheDocument()
    expect(screen.getByTestId('pulse-charts')).toBeInTheDocument()
    expect(await screen.findByTestId('breakdown-charts')).toBeInTheDocument()
  })
})
