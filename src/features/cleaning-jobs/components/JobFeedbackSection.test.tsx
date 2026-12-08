import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { JobFeedbackSection } from '@/features/cleaning-jobs/components/JobFeedbackSection'

const useClientFeedbacks = vi.fn()
const can = { create: true }

vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: can.create } }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useClientFeedbacks', () => ({
  useClientFeedbacks: (...args: unknown[]) => useClientFeedbacks(...args) as unknown,
}))
vi.mock('@/features/cleaning-jobs/components/FeedbackModal', () => ({
  FeedbackModal: (props: { initialIndex: number; initialMode: string; onClose: () => void }) => (
    <div data-testid="modal">
      {props.initialMode}:{props.initialIndex}
      <button onClick={props.onClose}>close modal</button>
    </div>
  ),
}))

function feedback(n: number, rating: number, text: string | null = `Comment ${String(n)}`) {
  return { id: `f${String(n)}`, rating, feedback: text, created_at: '2026-12-05T10:00:00+00:00' }
}

function renderSection() {
  render(<JobFeedbackSection jobId="j1" clientName="Xavier Ashby" timeZone="UTC" />)
}

beforeEach(() => {
  can.create = true
  useClientFeedbacks.mockReturnValue({
    data: [feedback(1, 5), feedback(2, 3)],
    isLoading: false,
    error: null,
  })
})

describe('JobFeedbackSection', () => {
  it('shows the average and the count', () => {
    renderSection()
    expect(screen.getByText('4.0')).toBeInTheDocument()
    expect(screen.getByText('· 2 feedbacks')).toBeInTheDocument()
  })

  it('shows 3 feedbacks and a Show all button only past 3', async () => {
    useClientFeedbacks.mockReturnValue({
      data: [1, 2, 3, 4, 5].map((n) => feedback(n, 4)),
      isLoading: false,
      error: null,
    })
    renderSection()
    expect(screen.getAllByRole('button', { name: /^Feedback \d of 5/ })).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'Show all 5' }))
    expect(screen.getAllByRole('button', { name: /^Feedback \d of 5/ })).toHaveLength(5)
    await userEvent.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(screen.getAllByRole('button', { name: /^Feedback \d of 5/ })).toHaveLength(3)
  })

  it('has no Show all button for 3 feedbacks or fewer', () => {
    renderSection()
    expect(screen.queryByRole('button', { name: /show all/i })).not.toBeInTheDocument()
  })

  it('opens the modal at the clicked feedback', async () => {
    renderSection()
    await userEvent.click(screen.getByRole('button', { name: 'Feedback 2 of 2, 3 out of 5 stars' }))
    expect(screen.getByTestId('modal')).toHaveTextContent('view:1')
    await userEvent.click(screen.getByRole('button', { name: 'close modal' }))
    expect(screen.queryByTestId('modal')).not.toBeInTheDocument()
  })

  it('opens the modal on the New feedback form from Add feedback', async () => {
    renderSection()
    await userEvent.click(screen.getByRole('button', { name: /add feedback/i }))
    expect(screen.getByTestId('modal')).toHaveTextContent('new:0')
  })

  it('hides Add feedback from a user who may not create feedbacks', () => {
    can.create = false
    renderSection()
    expect(screen.queryByRole('button', { name: /add feedback/i })).not.toBeInTheDocument()
  })

  it('shows "No comment" for a feedback without text', () => {
    useClientFeedbacks.mockReturnValue({
      data: [feedback(1, 4, null)],
      isLoading: false,
      error: null,
    })
    renderSection()
    expect(screen.getByText('No comment')).toBeInTheDocument()
    expect(screen.getByText('· 1 feedback')).toBeInTheDocument()
  })

  it('shows an empty state with an Add button when the user may add', () => {
    useClientFeedbacks.mockReturnValue({ data: [], isLoading: false, error: null })
    renderSection()
    expect(screen.getByText('No feedback yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add feedback/i })).toBeInTheDocument()
  })

  it('shows only the empty notice when the user may not add', () => {
    can.create = false
    useClientFeedbacks.mockReturnValue({ data: [], isLoading: false, error: null })
    renderSection()
    expect(screen.getByText('No feedback yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /add feedback/i })).not.toBeInTheDocument()
  })

  it('shows the database error', () => {
    useClientFeedbacks.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('denied'),
    })
    renderSection()
    expect(screen.getByText('denied')).toBeInTheDocument()
  })
})
