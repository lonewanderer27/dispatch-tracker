import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DeleteClientButton } from '@/features/clients/components/DeleteClientButton'

const deleteClient = vi.fn()
const invalidate = vi.fn()

vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

// The component imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

vi.mock('@/features/clients/api/deleteClient', () => ({
  deleteClient: (...args: unknown[]) => deleteClient(...args) as unknown,
}))

describe('DeleteClientButton', () => {
  it('deletes the client after confirmation and refreshes the list', async () => {
    deleteClient.mockResolvedValue(undefined)
    render(<DeleteClientButton clientId="d1" />)
    await userEvent.click(screen.getByRole('button', { name: 'delete' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    expect(deleteClient).toHaveBeenCalledWith(expect.anything(), 'd1')
    expect(invalidate).toHaveBeenCalledWith({ resource: 'clients', invalidates: ['list'] })
  })

  it('does not delete when the confirmation is cancelled', async () => {
    render(<DeleteClientButton clientId="d1" />)
    await userEvent.click(screen.getByRole('button', { name: 'delete' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(deleteClient).not.toHaveBeenCalled()
  })
})
