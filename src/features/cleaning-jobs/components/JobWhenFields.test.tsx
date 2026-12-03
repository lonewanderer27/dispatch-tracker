import { render, screen } from '@testing-library/react'
import { Form } from 'antd'
import { describe, expect, it, vi } from 'vitest'
import { JobWhenFields } from '@/features/cleaning-jobs/components/JobWhenFields'

vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({ selectProps: { options: [] } }),
}))

describe('JobWhenFields', () => {
  it('shows the date, the middle field and the cleaning type, with the time zone hint', () => {
    render(
      <Form>
        <JobWhenFields
          timeZone="America/Edmonton"
          middle={
            <Form.Item label="Status" name="status">
              <input />
            </Form.Item>
          }
        />
      </Form>,
    )
    expect(screen.getByText('Date and time')).toBeInTheDocument()
    expect(screen.getByText('Status')).toBeInTheDocument()
    // The label, and the same words as the select's placeholder.
    expect(screen.getAllByText('Cleaning type').length).toBeGreaterThan(0)
    expect(screen.getByText('Times are in America/Edmonton.')).toBeInTheDocument()
  })
})
