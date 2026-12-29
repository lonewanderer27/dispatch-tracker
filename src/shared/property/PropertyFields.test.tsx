import { render, screen, waitFor } from '@testing-library/react'
import { Form } from 'antd'
import { describe, expect, it, vi } from 'vitest'
import { PropertyFields } from '@/shared/property/PropertyFields'

vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({ selectProps: { options: [{ value: 't1', label: 'House' }] } }),
}))

const WHOLE_FORM: (string | number)[] = []
const NESTED: (string | number)[] = ['new_property']

const complete = {
  address_line_1: '1 Main St',
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0N3',
  country_code: 'CA',
}

describe('PropertyFields', () => {
  it('shows every field, and the map preview is off until the address is complete', () => {
    render(
      <Form>
        <PropertyFields namePath={WHOLE_FORM} />
      </Form>,
    )
    for (const label of ['Property type', 'Square feet', 'Address line 1', 'City', 'Postal code']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: /Preview in Google Maps/ })).toBeDisabled()
  })

  it('reads the values at the path it is given', async () => {
    render(
      <Form initialValues={{ new_property: complete }}>
        <PropertyFields namePath={NESTED} />
      </Form>,
    )
    expect(screen.getByLabelText('City')).toHaveValue('Edmonton')
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Preview in Google Maps/ })).toBeEnabled()
    })
  })

  it('reads the values at the root of the form with an empty path', async () => {
    render(
      <Form initialValues={complete}>
        <PropertyFields namePath={WHOLE_FORM} />
      </Form>,
    )
    expect(screen.getByLabelText('Address line 1')).toHaveValue('1 Main St')
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Preview in Google Maps/ })).toBeEnabled()
    })
  })

  it('keeps Square feet optional', async () => {
    let capturedValidate: (() => Promise<unknown>) | undefined
    function Wrapper() {
      const [antdForm] = Form.useForm()
      capturedValidate = () => antdForm.validateFields()
      return (
        <Form form={antdForm} initialValues={{ ...complete, property_type_id: 't1' }}>
          <PropertyFields namePath={WHOLE_FORM} />
        </Form>
      )
    }
    render(<Wrapper />)
    expect(screen.getByLabelText('Square feet')).toHaveAttribute('placeholder', 'Optional')
    await expect(capturedValidate?.()).resolves.toMatchObject({ property_type_id: 't1' })
  })
})
