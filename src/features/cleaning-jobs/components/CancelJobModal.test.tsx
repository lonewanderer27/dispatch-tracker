import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CancelJobModal } from '@/features/cleaning-jobs/components/CancelJobModal'

describe('CancelJobModal', () => {
  it('submits trimmed reason on confirm', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup({ delay: null })

    render(
      <CancelJobModal
        job={{ id: 'j1', clientName: 'Xavier Ashby', schedule: '2026-12-28T16:00:00Z' }}
        timeZone="UTC"
        onConfirm={onConfirm}
        onClose={vi.fn()}
      />,
    )

    expect(
      screen.getByRole('dialog', { name: "Cancel Xavier Ashby's cleaning job?" }),
    ).toBeInTheDocument()
    await user.type(screen.getByLabelText('Cancellation reason'), '  Client out of town  ')
    await user.click(screen.getByRole('button', { name: 'Cancel job' }))

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith('Client out of town')
    })
  })

  it('passes null when no reason is entered and calls onClose on Keep job', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined)
    const onClose = vi.fn()
    const user = userEvent.setup({ delay: null })

    render(
      <CancelJobModal
        job={{ id: 'j1', clientName: 'Xavier Ashby' }}
        timeZone="UTC"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Cancel job' }))
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith(null)
    })

    await user.click(screen.getByRole('button', { name: 'Keep job' }))
    expect(onClose).toHaveBeenCalled()
  })
})
