import { render, screen } from '@testing-library/react'
import { Form, Row } from 'antd'
import { describe, expect, it } from 'vitest'
import { JobDetailFields } from '@/features/cleaning-jobs/components/JobDetailFields'

describe('JobDetailFields', () => {
  it('shows the hours and total rate fields with hints', () => {
    render(
      <Form>
        <Row>
          <JobDetailFields />
        </Row>
      </Form>,
    )
    expect(screen.getByText('Hours')).toBeInTheDocument()
    expect(screen.getByLabelText('Hours')).toBeEnabled()
    expect(screen.getByText('Total rate (CAD)')).toBeInTheDocument()
    expect(screen.getByText('Total flat rate for the whole job (not hourly).')).toBeInTheDocument()
    expect(screen.getByText('Whole hours, from 1 to 24.')).toBeInTheDocument()
  })

  it('disables Hours and explains why when hoursLocked is true', () => {
    render(
      <Form>
        <Row>
          <JobDetailFields hoursLocked />
        </Row>
      </Form>,
    )
    expect(screen.getByLabelText('Hours')).toBeDisabled()
    expect(
      screen.getByText(
        'Locked once In Progress. Extend In Progress jobs from the Cleaning Jobs list or view page.',
      ),
    ).toBeInTheDocument()
  })

  it('displays extendedHours when locked and extended, while preserving original hours in the hidden field', () => {
    render(
      <Form initialValues={{ hours: 4 }}>
        <Row>
          <JobDetailFields hoursLocked extendedHours={5.5} originalHours={4} />
        </Row>
      </Form>,
    )
    expect(screen.getByLabelText('Hours')).toBeDisabled()
    expect(screen.getByLabelText('Hours')).toHaveValue('5.5')
    expect(screen.getByText('Extended from 4 hrs. Locked once In Progress.')).toBeInTheDocument()
  })
})
