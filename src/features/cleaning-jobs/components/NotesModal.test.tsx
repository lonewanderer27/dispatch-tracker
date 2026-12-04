import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NotesModal } from '@/features/cleaning-jobs/components/NotesModal'

describe('NotesModal', () => {
  it('shows the full notes under the client name', () => {
    render(<NotesModal notes="Full text" clientName="Client One" onClose={vi.fn()} />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Notes for Client One')).toBeInTheDocument()
    expect(screen.getByText('Full text')).toBeInTheDocument()
  })

  it('shows no dialog when there are no notes to show', () => {
    render(<NotesModal notes={null} clientName="Client One" onClose={vi.fn()} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
