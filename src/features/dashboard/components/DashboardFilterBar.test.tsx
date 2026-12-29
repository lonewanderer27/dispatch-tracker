import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DashboardFilterBar } from '@/features/dashboard/components/DashboardFilterBar'

const WINDOW = {
  dateFrom: '2026-12-01',
  dateTo: '2026-12-31',
  prevFrom: '2026-10-31',
  prevTo: '2026-11-30',
}

describe('DashboardFilterBar', () => {
  it('renders comparison caption and switches period on click', async () => {
    const onChange = vi.fn()
    render(
      <DashboardFilterBar
        query={{ period: 'this_month', dateFrom: null, dateTo: null }}
        window={WINDOW}
        onChange={onChange}
      />,
    )

    expect(screen.getByText(/Comparing Dec 1, 2026 – Dec 31, 2026/)).toBeInTheDocument()
    await userEvent.click(screen.getByText('This week'))
    expect(onChange).toHaveBeenCalledWith({ period: 'this_week', dateFrom: null, dateTo: null })
  })

  it('shows the custom RangePicker when period is custom', () => {
    render(
      <DashboardFilterBar
        query={{ period: 'custom', dateFrom: '2026-12-01', dateTo: '2026-12-15' }}
        window={WINDOW}
        onChange={vi.fn()}
      />,
    )
    expect(screen.getByPlaceholderText('Start date')).toBeInTheDocument()
  })
})
