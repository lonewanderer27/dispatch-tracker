import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PreferredStar } from '@/features/cleaning-jobs/components/PreferredStar'

const mutate = vi.fn()
const useCan = vi.fn()

vi.mock('@refinedev/core', () => ({ useCan: (args: unknown) => useCan(args) as unknown }))
vi.mock('@/features/cleaning-jobs/hooks/useSetClientPreferredCleaner', () => ({
  useSetClientPreferredCleaner: () => ({ mutate, isPending: false }),
}))

beforeEach(() => {
  mutate.mockReset()
  useCan.mockReset()
  useCan.mockReturnValue({ data: { can: true } })
})

describe('PreferredStar', () => {
  it('shows the filled star for a preferred cleaner and removes the mark on click', async () => {
    render(<PreferredStar clientId="cl1" cleanerId="k1" preferred />)
    expect(screen.getByLabelText('Preferred cleaner')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Remove preferred cleaner' }))
    expect(mutate).toHaveBeenCalledWith(
      { clientId: 'cl1', cleanerId: 'k1', preferred: false },
      expect.any(Object),
    )
  })

  it('shows the filled star without a button for a user who may not delete', () => {
    useCan.mockReturnValue({ data: { can: false } })
    render(<PreferredStar clientId="cl1" cleanerId="k1" preferred />)
    expect(screen.getByLabelText('Preferred cleaner')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('marks the cleaner as preferred for the client when the outline star is clicked', async () => {
    render(<PreferredStar clientId="cl1" cleanerId="k1" preferred={false} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark as preferred cleaner' }))
    expect(mutate).toHaveBeenCalledWith(
      { clientId: 'cl1', cleanerId: 'k1', preferred: true },
      expect.any(Object),
    )
  })

  it('shows nothing without a client', () => {
    render(<PreferredStar cleanerId="k1" preferred={false} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows nothing for a user who may not change preferred cleaners', () => {
    useCan.mockReturnValue({ data: { can: false } })
    render(<PreferredStar clientId="cl1" cleanerId="k1" preferred={false} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
