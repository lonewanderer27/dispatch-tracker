import { render, screen } from '@testing-library/react'
import { Form } from 'antd'
import { describe, expect, it } from 'vitest'
import { JobDetailFields } from '@/features/cleaning-jobs/components/JobDetailFields'

describe('JobDetailFields', () => {
  it('shows the estimated hours, rate and notes fields with the hours hint', () => {
    render(
      <Form>
        <JobDetailFields />
      </Form>,
    )
    expect(screen.getByText('Estimated hours')).toBeInTheDocument()
    expect(screen.getByText('Rate (CAD)')).toBeInTheDocument()
    expect(screen.getByText('Notes')).toBeInTheDocument()
    expect(screen.getByText('Whole hours, from 1 to 24.')).toBeInTheDocument()
  })
})
