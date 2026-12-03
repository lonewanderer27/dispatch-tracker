import { render, screen } from '@testing-library/react'
import { Form } from 'antd'
import { describe, expect, it, vi } from 'vitest'
import { JobCleanersFields } from '@/features/cleaning-jobs/components/JobCleanersFields'

vi.mock('@/features/cleaning-jobs/components/CleanerAssignment', () => ({
  CleanerAssignment: (props: { companyId?: string; clientId?: string }) => (
    <div data-testid="picker">
      {props.companyId}/{props.clientId}
    </div>
  ),
}))

describe('JobCleanersFields', () => {
  it('shows the heading, the picker with the company and client, and the hint', () => {
    render(
      <Form>
        <JobCleanersFields companyId="c1" clientId="d1" extra="Hint" />
      </Form>,
    )
    expect(screen.getByText('Cleaners (optional)')).toBeInTheDocument()
    expect(screen.getByText('Assign cleaners')).toBeInTheDocument()
    expect(screen.getByText('Hint')).toBeInTheDocument()
    expect(screen.getByTestId('picker')).toHaveTextContent('c1/d1')
  })
})
