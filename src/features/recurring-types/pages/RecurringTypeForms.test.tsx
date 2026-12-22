import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { RecurringTypeCreate } from '@/features/recurring-types/pages/RecurringTypeCreate'
import { RecurringTypeEdit } from '@/features/recurring-types/pages/RecurringTypeEdit'

const onFinish = vi.fn()
const loaded = vi.hoisted((): { values: Record<string, unknown> } => ({ values: {} }))

vi.mock('@refinedev/antd', () => {
  function useForm() {
    const [form] = Form.useForm()
    const hasInitialValues = Object.keys(loaded.values).length > 0
    return {
      formProps: {
        form,
        onFinish,
        ...(hasInitialValues ? { initialValues: loaded.values } : {}),
      },
      saveButtonProps: {
        onClick: () => {
          form.submit()
        },
      },
      query: { isLoading: false },
    }
  }
  function Page({ children, saveButtonProps }: { children: ReactNode; saveButtonProps: object }) {
    return (
      <div>
        {children}
        <button type="button" {...saveButtonProps}>
          Save
        </button>
      </div>
    )
  }
  return { useForm, Create: Page, Edit: Page }
})

function dropdown() {
  const element = document.querySelector<HTMLElement>(
    '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
  )
  if (!element) throw new Error('the dropdown is not open')
  return element
}

describe('RecurringTypeCreate', () => {
  it('sends the grey default colour when none is picked', async () => {
    loaded.values = {}
    render(<RecurringTypeCreate />)
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Quarterly')
    await userEvent.type(screen.getByRole('textbox', { name: 'Code' }), 'quarterly')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(onFinish).toHaveBeenCalledWith({
        name: 'Quarterly',
        code: 'quarterly',
        color_motif: 'default',
        sort_order: 1000,
      })
    })
  })

  it('sends the picked colour and custom sort order', async () => {
    loaded.values = {}
    render(<RecurringTypeCreate />)
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Quarterly')
    await userEvent.type(screen.getByRole('textbox', { name: 'Code' }), 'quarterly')
    await userEvent.click(screen.getByRole('combobox', { name: 'Color' }))
    await userEvent.click(within(dropdown()).getByText('Lime'))
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Order' }))
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Order' }), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(onFinish).toHaveBeenCalledWith({
        name: 'Quarterly',
        code: 'quarterly',
        color_motif: 'lime',
        sort_order: 5,
      })
    })
  })
})

describe('RecurringTypeEdit', () => {
  it('shows the stored colour and code read-only, and sends the new values', async () => {
    loaded.values = { code: 'weekly', name: 'Weekly', color_motif: 'cyan', sort_order: 2 }
    render(<RecurringTypeEdit />)
    expect(screen.getByRole('textbox', { name: 'Code' })).toHaveAttribute('readonly')
    expect(screen.getByText('Cyan')).toHaveClass('ant-tag-cyan')
    await userEvent.click(screen.getByRole('combobox', { name: 'Color' }))
    await userEvent.click(within(dropdown()).getByText('Red'))
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Order' }))
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Order' }), '99')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(onFinish).toHaveBeenCalledWith({
        code: 'weekly',
        name: 'Weekly',
        color_motif: 'red',
        sort_order: 99,
      })
    })
  })
})
