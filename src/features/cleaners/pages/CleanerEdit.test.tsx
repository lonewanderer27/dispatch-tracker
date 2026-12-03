import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerEdit } from '@/features/cleaners/pages/CleanerEdit'

const updateCleanerWithCompanies = vi.fn()
const invalidate = vi.fn()
const navigate = vi.fn()
const { messageError } = vi.hoisted(() => ({ messageError: vi.fn() }))

// The cleaner as the page loads it: Ada is linked to The Tidy Team only.
const cleaner = {
  id: 'k1',
  first_name: 'Ada',
  middle_name: null,
  last_name: 'Lovelace',
  company_cleaners: [{ company_id: 'co1' }],
}

vi.mock('@/features/cleaners/api/updateCleanerWithCompanies', () => ({
  updateCleanerWithCompanies: (...args: unknown[]) =>
    updateCleanerWithCompanies(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) } }
})
vi.mock('@refinedev/antd', () => ({
  Edit: ({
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
  useOne: () => ({ result: cleaner, query: { isLoading: false } }),
  useInvalidate: () => invalidate,
}))
vi.mock('react-router', () => ({
  useNavigate: () => navigate,
  useParams: () => ({ id: 'k1' }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  updateCleanerWithCompanies.mockResolvedValue(undefined)
})

describe('CleanerEdit', () => {
  it("shows the cleaner's current companies as selected", () => {
    render(<CleanerEdit />)
    expect(screen.getByTitle('The Tidy Team')).toBeInTheDocument()
    expect(screen.queryByTitle('Total Home Care')).not.toBeInTheDocument()
  })

  it('saves the companies left after removing one and adding another', async () => {
    render(<CleanerEdit />)

    // antd hides the remove icon from assistive tech, so find it by its class.
    const selected = screen.getByTitle('The Tidy Team').closest('.ant-select-selection-item')
    const removeIcon = selected?.querySelector('.ant-select-selection-item-remove')
    expect(removeIcon).toBeTruthy()
    await userEvent.click(removeIcon as HTMLElement)

    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        first_name: 'Ada',
        last_name: 'Lovelace',
        company_ids: ['co2'],
      }),
    )
    expect(invalidate).toHaveBeenCalledWith({
      resource: 'cleaners',
      invalidates: ['list', 'detail'],
    })
  })

  it('stays on the page and shows the error when the save is refused', async () => {
    updateCleanerWithCompanies.mockRejectedValueOnce(
      new Error('Cleaner k1 not found or not allowed to change'),
    )
    render(<CleanerEdit />)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('Cleaner k1 not found or not allowed to change')
    })
    expect(navigate).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
  })
})
