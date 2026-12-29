import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HourExtensionHistory } from '@/features/cleaning-jobs/components/HourExtensionHistory'

describe('HourExtensionHistory', () => {
  it('shows emptyText when there are no extensions', () => {
    render(<HourExtensionHistory originalHours={4} extensions={[]} timeZone="UTC" />)
    expect(screen.getByText('No hour extensions')).toBeInTheDocument()
  })

  it('shows each extension newest-first with previous -> new hours, delta, reason, and timestamp', () => {
    render(
      <HourExtensionHistory
        originalHours={4}
        extensions={[
          {
            id: 'e1',
            cleaning_job_id: 'j1',
            new_hours: 5.5,
            reason: 'Heavy buildup',
            changed_by: null,
            created_at: '2026-12-26T15:00:00Z',
          },
          {
            id: 'e2',
            cleaning_job_id: 'j1',
            new_hours: 7,
            reason: 'Extra bathroom requested',
            changed_by: null,
            created_at: '2026-12-26T16:30:00Z',
          },
        ]}
        timeZone="UTC"
      />,
    )

    expect(screen.getByText('5.5 hrs → 7 hrs')).toBeInTheDocument()
    expect(screen.getAllByText('+1.5 hrs')).toHaveLength(2)
    expect(screen.getByText('Extra bathroom requested')).toBeInTheDocument()
    expect(screen.getByText('4 hrs → 5.5 hrs')).toBeInTheDocument()
    expect(screen.getByText('Heavy buildup')).toBeInTheDocument()
    expect(screen.getByText('Sat 26 Dec 2026, 3:00 PM')).toBeInTheDocument()
    expect(screen.getByText('Sat 26 Dec 2026, 4:30 PM')).toBeInTheDocument()
  })
})
