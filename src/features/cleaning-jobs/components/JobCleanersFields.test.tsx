import { render, screen } from '@testing-library/react'
import { Form } from 'antd'
import dayjs from 'dayjs'
import { describe, expect, it, vi } from 'vitest'
import { JobCleanersFields } from '@/features/cleaning-jobs/components/JobCleanersFields'

vi.mock('@/features/cleaning-jobs/components/CleanerAssignment', () => ({
  CleanerAssignment: (props: {
    companyId?: string
    clientId?: string
    timeZone?: string
    schedule?: { format: (f: string) => string }
  }) => (
    <div data-testid="picker">
      {props.companyId}/{props.clientId}/{props.timeZone}/{props.schedule?.format('YYYY-MM-DD')}
    </div>
  ),
}))

describe('JobCleanersFields', () => {
  it('shows the heading, the picker with company, client, schedule and time zone, and the hint', () => {
    render(
      <Form>
        <JobCleanersFields
          companyId="c1"
          clientId="d1"
          schedule={dayjs('2026-12-23T09:00:00')}
          timeZone="America/Edmonton"
          extra="Hint"
        />
      </Form>,
    )
    expect(screen.getByText('Cleaners (optional)')).toBeInTheDocument()
    expect(screen.getByText('Assign cleaners')).toBeInTheDocument()
    expect(screen.getByText('Hint')).toBeInTheDocument()
    expect(screen.getByTestId('picker')).toHaveTextContent('c1/d1/America/Edmonton/2026-12-23')
  })
})
