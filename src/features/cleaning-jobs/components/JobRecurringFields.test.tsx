import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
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

vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    DatePicker: ({
      id,
      disabled,
      value,
      onChange,
    }: {
      id?: string
      disabled?: boolean
      value?: Dayjs | null
      onChange?: (next: Dayjs | null) => void
    }) => (
      <input
        id={id}
        disabled={disabled}
        value={value ? value.format('YYYY-MM-DD') : ''}
        onChange={(event) => {
          onChange?.(event.target.value ? dayjs(event.target.value) : null)
        }}
      />
    ),
  }
})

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

  it('rejects Effective until before Effective from (including when Effective from moves later)', async () => {
    render(
      <Form initialValues={{ recurring_type_id: 'rt2' }}>
        <JobRecurringFields />
      </Form>,
    )

    fireEvent.change(screen.getByLabelText('Effective from'), { target: { value: '2026-04-01' } })
    fireEvent.change(screen.getByLabelText('Effective until'), { target: { value: '2026-03-31' } })

    expect(await screen.findByText('End date cannot be before start date')).toBeInTheDocument()

    // Move Effective until after Effective from -> valid, then push Effective from past it -> invalid again
    fireEvent.change(screen.getByLabelText('Effective until'), { target: { value: '2026-04-15' } })
    await waitFor(() => {
      expect(screen.queryByText('End date cannot be before start date')).not.toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText('Effective from'), { target: { value: '2026-05-01' } })
    expect(await screen.findByText('End date cannot be before start date')).toBeInTheDocument()
  })

  it('rejects invalid Dayjs dates in Effective from and Effective until', async () => {
    render(
      <Form initialValues={{ recurring_type_id: 'rt2' }}>
        <JobRecurringFields />
      </Form>,
    )

    fireEvent.change(screen.getByLabelText('Effective from'), { target: { value: 'not-a-date' } })
    fireEvent.change(screen.getByLabelText('Effective until'), { target: { value: 'not-a-date' } })

    expect(await screen.findByText('Enter a valid start date')).toBeInTheDocument()
    expect(await screen.findByText('Enter a valid end date')).toBeInTheDocument()
  })
})
