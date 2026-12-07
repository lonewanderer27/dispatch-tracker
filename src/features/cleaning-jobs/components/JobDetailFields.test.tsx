import { render, screen } from '@testing-library/react'
import { Form, Row } from 'antd'
import { describe, expect, it } from 'vitest'
import { JobDetailFields } from '@/features/cleaning-jobs/components/JobDetailFields'

describe('JobDetailFields', () => {
  it('shows the estimated hours and rate fields with the hours hint', () => {
    render(
      <Form>
        <Row>
          <JobDetailFields />
        </Row>
      </Form>,
    )
    expect(screen.getByText('Estimated hours')).toBeInTheDocument()
    expect(screen.getByText('Rate (CAD)')).toBeInTheDocument()
    expect(screen.getByText('Whole hours, from 1 to 24.')).toBeInTheDocument()
  })
})
