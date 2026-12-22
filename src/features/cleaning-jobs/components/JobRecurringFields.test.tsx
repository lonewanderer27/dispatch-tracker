import { render, screen } from '@testing-library/react'
import { Form } from 'antd'
import { describe, expect, it, vi } from 'vitest'
import { JobRecurringFields } from '@/features/cleaning-jobs/components/JobRecurringFields'

vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({
    selectProps: {
      options: [
        { label: 'Recurring', value: 'rt1' },
        { label: 'Weekly', value: 'rt2' },
      ],
    },
  }),
}))

describe('JobRecurringFields', () => {
  it('disables effective date inputs until a recurring type is set', () => {
    render(
      <Form>
        <JobRecurringFields />
      </Form>,
    )

    expect(screen.getByLabelText('Effective from')).toBeDisabled()
    expect(screen.getByLabelText('Effective until')).toBeDisabled()
  })

  it('enables effective date inputs when a recurring type is selected', () => {
    render(
      <Form initialValues={{ recurring_type_id: 'rt2' }}>
        <JobRecurringFields />
      </Form>,
    )

    expect(screen.getByLabelText('Effective from')).toBeEnabled()
    expect(screen.getByLabelText('Effective until')).toBeEnabled()
  })
})
