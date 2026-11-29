import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerCreate } from '@/features/cleaners/pages/CleanerCreate'

const createCleaner = vi.fn()
const createLinks = vi.fn()
const navigate = vi.fn()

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
  useCreate: () => ({ mutate: createCleaner, mutation: { isPending: false } }),
  useCreateMany: () => ({ mutate: createLinks, mutation: { isPending: false } }),
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))

beforeEach(() => {
  vi.clearAllMocks()
})

async function fillName() {
  await userEvent.type(screen.getByLabelText('First name'), 'Tina')
  await userEvent.type(screen.getByLabelText('Last name'), 'Moran')
}

describe('CleanerCreate', () => {
  it('creates the cleaner, then one link per chosen company, then returns to the list', async () => {
    render(<CleanerCreate />)
    await fillName()
    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createCleaner).toHaveBeenCalledTimes(1)
    })
    const [cleanerRequest, cleanerCallbacks] = createCleaner.mock.calls[0] as [
      unknown,
      { onSuccess: (result: { data: { id: string } }) => void },
    ]
    // company_ids is a form field, not a column, so it must not reach the cleaners insert.
    expect(cleanerRequest).toEqual({
      resource: 'cleaners',
      values: { first_name: 'Tina', last_name: 'Moran' },
    })

    cleanerCallbacks.onSuccess({ data: { id: 'k9' } })
    expect(createLinks).toHaveBeenCalledWith(
      {
        resource: 'company_cleaners',
        values: [
          { cleaner_id: 'k9', company_id: 'co1' },
          { cleaner_id: 'k9', company_id: 'co2' },
        ],
      },
      expect.any(Object),
    )
  })

  it('saves a cleaner with no companies without creating any links', async () => {
    render(<CleanerCreate />)
    await fillName()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createCleaner).toHaveBeenCalledTimes(1)
    })
    const [, cleanerCallbacks] = createCleaner.mock.calls[0] as [
      unknown,
      { onSuccess: (result: { data: { id: string } }) => void },
    ]
    cleanerCallbacks.onSuccess({ data: { id: 'k9' } })

    expect(createLinks).not.toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith('/cleaners')
  })
})
