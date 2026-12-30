import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { DashboardWorklists } from '@/features/dashboard/components/DashboardWorklists'

const useDashboardWorklists = vi.fn()
vi.mock('@/features/dashboard/hooks/useDashboardWorklists', () => ({
  useDashboardWorklists: (...args: unknown[]) => useDashboardWorklists(...args) as unknown,
}))

describe('DashboardWorklists', () => {
  it('renders all 4 worklist cards with job links and empty fallbacks', () => {
    useDashboardWorklists.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        understaffed_count: 1,
        understaffed_items: [
          {
            id: 'j1',
            schedule: '2026-12-30T16:00:00Z',
            client_name: 'Harbour View',
            assigned_count: 1,
            cleaners_needed: 2,
          },
        ],
        past_not_done_count: 0,
        past_not_done_items: [],
        done_not_invoiced_count: 1,
        done_not_invoiced_total: 240,
        done_not_invoiced_items: [
          {
            id: 'j2',
            schedule: '2026-12-20T16:00:00Z',
            client_name: 'Patel Home',
            total_rate: 240,
          },
        ],
        cancelled_not_rescheduled_count: 1,
        cancelled_not_rescheduled_items: [
          {
            id: 'j3',
            schedule: '2026-12-21T16:00:00Z',
            client_name: 'Granville Suites',
            cancellation_reason: 'Client out of town',
            total_rate: 180,
          },
        ],
      },
    })

    render(
      <MemoryRouter>
        <DashboardWorklists timeZone="America/Edmonton" />
      </MemoryRouter>,
    )

    expect(screen.getByText('Harbour View')).toBeInTheDocument()
    expect(screen.getByText('1/2')).toBeInTheDocument()
    expect(screen.getByText('No overdue open jobs')).toBeInTheDocument()
    expect(screen.getByText('Done, No Invoice')).toBeInTheDocument()
    expect(screen.getByText('Client out of town')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Harbour View' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j1',
    )
  })
})
