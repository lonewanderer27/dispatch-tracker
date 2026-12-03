import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerCreate } from '@/features/cleaners/pages/CleanerCreate'

const createCleanerWithCompanies = vi.fn()
const invalidate = vi.fn()
const navigate = vi.fn()
const { messageError } = vi.hoisted(() => ({ messageError: vi.fn() }))

// The error toast comes from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) } }
})

vi.mock('@/features/cleaners/api/createCleanerWithCompanies', () => ({
  createCleanerWithCompanies: (...args: unknown[]) =>
    createCleanerWithCompanies(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@refinedev/antd', () => ({
  Create: ({
    children,
    saveButtonProps,
  }: {
    children: ReactNode
    saveButtonProps: { onClick: () => void }
  }) => (
    <div>
      {children}
      <button onClick={saveButtonProps.onClick}>Save</button>
    </div>
  ),
  useSelect: () => ({
    selectProps: {
      options: [
        { label: 'The Tidy Team', value: 'co1' },
        { label: 'Total Home Care', value: 'co2' },
      ],
    },
  }),
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  createCleanerWithCompanies.mockResolvedValue('k9')
})

async function fillName() {
  await userEvent.type(screen.getByLabelText('First name'), 'Tina')
  await userEvent.type(screen.getByLabelText('Last name'), 'Moran')
}

describe('CleanerCreate', () => {
  it('saves the cleaner and its companies in one call, then refreshes and returns to the list', async () => {
    render(<CleanerCreate />)
    await fillName()
    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(createCleanerWithCompanies).toHaveBeenCalledTimes(1)
    expect(createCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        first_name: 'Tina',
        last_name: 'Moran',
        company_ids: ['co1', 'co2'],
      }),
    )
    expect(invalidate).toHaveBeenCalledWith({ resource: 'cleaners', invalidates: ['list'] })
  })

  it('saves a cleaner with no companies', async () => {
    render(<CleanerCreate />)
    await fillName()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(createCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ company_ids: [] }),
    )
  })

  it('stays on the form and shows the error when the save is refused', async () => {
    createCleanerWithCompanies.mockRejectedValueOnce(
      new Error('new row violates row-level security'),
    )
    render(<CleanerCreate />)
    await fillName()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('new row violates row-level security')
    })
    expect(navigate).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
  })
})
