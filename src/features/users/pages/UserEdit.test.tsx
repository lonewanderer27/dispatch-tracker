import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UserEdit } from '@/features/users/pages/UserEdit'

const mocks = vi.hoisted(() => ({
  updateUserProfile: vi.fn(),
  invalidate: vi.fn(),
  navigate: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

const state = vi.hoisted(
  (): {
    id: string
    identityId: string
    values: { display_name: string; role_id: string; company_id: string | null }
  } => ({
    id: 'u2',
    identityId: 'u1',
    values: {
      display_name: 'Local User',
      role_id: '30000000-0000-0000-0000-000000000002',
      company_id: 'co1',
    },
  }),
)

vi.mock('@refinedev/antd', () => {
  function useForm() {
    const [form] = Form.useForm()
    return {
      formProps: { form, initialValues: state.values },
      saveButtonProps: {
        onClick: () => {
          form.submit()
        },
      },
      query: { isLoading: false },
      id: state.id,
    }
  }
  function useSelect({ resource }: { resource: string }) {
    return {
      selectProps: {
        options:
          resource === 'companies'
            ? [
                { label: 'The Tidy Team', value: 'co1' },
                { label: 'Maids in Pink', value: 'co2' },
              ]
            : [
                { label: 'Admin', value: '30000000-0000-0000-0000-000000000001' },
                { label: 'User', value: '30000000-0000-0000-0000-000000000002' },
              ],
      },
    }
  }
  function Edit({ children, saveButtonProps }: { children: ReactNode; saveButtonProps: object }) {
    return (
      <div>
        {children}
        <button type="button" {...saveButtonProps}>
          Save
        </button>
      </div>
    )
  }
  return { useForm, useSelect, Edit }
})
vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => ({ data: { id: state.identityId } }),
  useInvalidate: () => mocks.invalidate,
}))
vi.mock('react-router', () => ({ useNavigate: () => mocks.navigate }))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/users/api/updateUserProfile', () => ({
  updateUserProfile: (...args: unknown[]) => mocks.updateUserProfile(...args) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  return { ...actual, message: { success: mocks.messageSuccess, error: mocks.messageError } }
})

function dropdown() {
  const el = document.querySelector<HTMLElement>(
    '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
  )
  if (!el) throw new Error('dropdown not open')
  return el
}

beforeEach(() => {
  vi.clearAllMocks()
  state.id = 'u2'
  state.identityId = 'u1'
  state.values = {
    display_name: 'Local User',
    role_id: '30000000-0000-0000-0000-000000000002',
    company_id: 'co1',
  }
  mocks.updateUserProfile.mockResolvedValue(undefined)
  mocks.invalidate.mockResolvedValue(undefined)
})

describe('UserEdit', () => {
  it('saves the chosen company_id alongside display_name and role_id', async () => {
    render(<UserEdit />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(within(dropdown()).getByText('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(mocks.updateUserProfile).toHaveBeenCalledWith(
        { tag: 'client' },
        {
          id: 'u2',
          displayName: 'Local User',
          roleId: '30000000-0000-0000-0000-000000000002',
          companyId: 'co2',
        },
      )
    })
  })

  it('clears company_id to null when cleared, and allows editing own company while Role stays disabled', async () => {
    state.id = 'u1'
    render(<UserEdit />)
    expect(screen.getByRole('combobox', { name: 'Role' })).toBeDisabled()
    expect(screen.getByRole('combobox', { name: 'Company' })).toBeEnabled()

    const clear = document.querySelector('.ant-select-clear')
    if (!clear) throw new Error('clear button not found')
    fireEvent.mouseDown(clear)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(mocks.updateUserProfile).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ id: 'u1', companyId: null }),
      )
    })
  })
})
