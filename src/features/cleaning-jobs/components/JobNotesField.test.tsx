import { render, screen } from '@testing-library/react'
import { Form } from 'antd'
import { describe, expect, it } from 'vitest'
import { JobNotesField } from '@/features/cleaning-jobs/components/JobNotesField'

describe('JobNotesField', () => {
  it('shows the Notes field with its placeholder', () => {
    render(
      <Form>
        <JobNotesField />
      </Form>,
    )
    expect(screen.getByLabelText('Notes')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Optional')).toBeInTheDocument()
  })
})
