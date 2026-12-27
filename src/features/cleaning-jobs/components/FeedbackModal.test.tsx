import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FeedbackModal } from '@/features/cleaning-jobs/components/FeedbackModal'
import type { CleaningJobListRow } from '@/types/db'

const useClientFeedbacks = vi.fn()
const createMutate = vi.fn()
const updateMutate = vi.fn()
const can = { create: true, edit: true }

vi.mock('@refinedev/core', () => ({
  useCan: ({ action }: { action: 'create' | 'edit' }) => ({ data: { can: can[action] } }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useClientFeedbacks', () => ({
  useClientFeedbacks: (...args: unknown[]) => useClientFeedbacks(...args) as unknown,
}))
vi.mock('@/features/cleaning-jobs/hooks/useCreateClientFeedback', () => ({
  useCreateClientFeedback: () => ({
    mutate: createMutate,
    reset: vi.fn(),
    isPending: false,
    error: null,
  }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useUpdateClientFeedback', () => ({
  useUpdateClientFeedback: () => ({
    mutate: updateMutate,
    reset: vi.fn(),
    isPending: false,
    error: null,
  }),
}))

const job = { id: 'j1', client_name: 'Xavier Ashby' } as CleaningJobListRow
const two = [
  { id: 'f2', rating: 3, feedback: 'Missed the oven', created_at: '2026-12-06T10:00:00+00:00' },
  { id: 'f1', rating: 5, feedback: null, created_at: '2026-12-05T10:00:00+00:00' },
]

beforeEach(() => {
  vi.clearAllMocks()
  can.create = true
  can.edit = true
  useClientFeedbacks.mockReturnValue({ data: two, isLoading: false, error: null })
})

describe('FeedbackModal', () => {
  it('asks for nothing while no job is chosen', () => {
    render(<FeedbackModal job={null} timeZone="UTC" onClose={vi.fn()} />)
    expect(useClientFeedbacks).toHaveBeenCalledWith(undefined)
  })

  it('shows the newest feedback and steps through the others with Back and Next', async () => {
    render(<FeedbackModal job={job} timeZone="UTC" onClose={vi.fn()} />)
    expect(useClientFeedbacks).toHaveBeenCalledWith('j1')
    expect(screen.getByText('Missed the oven')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('No comment')).toBeInTheDocument()
    expect(screen.getByText('Sat 5 Dec 2026, 10:00 AM')).toBeInTheDocument()
    expect(screen.getByText('2 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByText('Missed the oven')).toBeInTheDocument()
  })

  it('switches to edit mode on Update and saves the changed comment', async () => {
    render(<FeedbackModal job={job} timeZone="UTC" onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Update' }))
    const box = screen.getByPlaceholderText(/what did the client say/i)
    await userEvent.clear(box)
    await userEvent.type(box, 'Fine now')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(updateMutate).toHaveBeenCalledWith(
      { id: 'f2', rating: 3, feedback: 'Fine now' },
      expect.anything(),
    )
  })

  it('adds a new feedback only with a rating', async () => {
    render(<FeedbackModal job={job} timeZone="UTC" onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'New feedback' }))
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    const fourStars = screen.getAllByRole('radio')[3]
    if (!fourStars) throw new Error('no star')
    await userEvent.click(fourStars)
    await userEvent.type(screen.getByPlaceholderText(/what did the client say/i), 'Great')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(createMutate).toHaveBeenCalledWith(
      { cleaningJobId: 'j1', rating: 4, feedback: 'Great' },
      expect.anything(),
    )
  })

  it('hides Update and New feedback from a user who may not change them', () => {
    can.create = false
    can.edit = false
    render(<FeedbackModal job={job} timeZone="UTC" onClose={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New feedback' })).not.toBeInTheDocument()
  })

  it('opens straight into New feedback when the job has none and the user may add', () => {
    useClientFeedbacks.mockReturnValue({ data: [], isLoading: false, error: null })
    render(<FeedbackModal job={job} timeZone="UTC" onClose={vi.fn()} />)
    expect(screen.getByText('New feedback')).toBeInTheDocument()
    expect(screen.getByText('Pick a rating to save')).toBeInTheDocument()
  })

  it('shows an empty notice without buttons when the job has none and the user may not add', () => {
    can.create = false
    useClientFeedbacks.mockReturnValue({ data: [], isLoading: false, error: null })
    render(<FeedbackModal job={job} timeZone="UTC" onClose={vi.fn()} />)
    expect(screen.getByText('No feedback yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New feedback' })).not.toBeInTheDocument()
  })

  it('hides Back and Next when the job has one feedback', () => {
    useClientFeedbacks.mockReturnValue({ data: [two[0]], isLoading: false, error: null })
    render(<FeedbackModal job={job} timeZone="UTC" onClose={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
  })

  it('asks before discarding an edit and keeps the modal open on Keep editing', async () => {
    const onClose = vi.fn()
    render(<FeedbackModal job={job} timeZone="UTC" onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Update' }))
    await userEvent.type(screen.getByPlaceholderText(/what did the client say/i), ' more')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect((await screen.findAllByText('Discard changes?')).length).toBeGreaterThan(0)
    await userEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(screen.getByPlaceholderText(/what did the client say/i)).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('cancels an untouched edit without asking', async () => {
    render(<FeedbackModal job={job} timeZone="UTC" onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Update' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryAllByText('Discard changes?')).toHaveLength(0)
    expect(screen.getByText('Missed the oven')).toBeInTheDocument()
  })

  it('shows the database error', () => {
    useClientFeedbacks.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('denied'),
    })
    render(<FeedbackModal job={job} timeZone="UTC" onClose={vi.fn()} />)
    expect(screen.getByText('denied')).toBeInTheDocument()
  })

  it('calls onClose when the modal is dismissed', async () => {
    const onClose = vi.fn()
    render(<FeedbackModal job={job} timeZone="UTC" onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: /close/i }))
    expect(onClose).toHaveBeenCalled()
  })

  it('hides New feedback and Update buttons when readOnly is true', () => {
    render(<FeedbackModal job={job} timeZone="UTC" readOnly onClose={vi.fn()} />)
    expect(screen.getByText('Missed the oven')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New feedback' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Update' })).toBeNull()
  })
})
