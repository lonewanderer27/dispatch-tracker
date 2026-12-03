import { render, screen } from '@testing-library/react'
import { Form } from 'antd'
import { describe, expect, it } from 'vitest'
import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'

describe('JobPetsField', () => {
  it('shows the Pets label and its placeholder', () => {
    render(
      <Form>
        <JobPetsField />
      </Form>,
    )
    expect(screen.getByText('Pets')).toBeInTheDocument()
    expect(
      screen.getByPlaceholderText('Optional, for example two dogs, one is nervous'),
    ).toBeInTheDocument()
  })
})
