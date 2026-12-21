import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'

const useSelect = vi.fn()

vi.mock('@/features/cleaning-jobs/components/PreferredStar', () => ({
  PreferredStar: ({ preferred }: { preferred: boolean }) =>
    preferred ? <span aria-label="Preferred cleaner" /> : null,
}))

vi.mock('@/features/cleaning-jobs/hooks/useCleanersHours', () => ({
  useCleanersHours: () => ({ data: undefined, isLoading: false }),
}))

vi.mock('@refinedev/antd', () => ({
  Create: ({ children, title }: { children: ReactNode; title?: string }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
  useSelect: (args: unknown) => useSelect(args) as unknown,
}))
vi.mock('@refinedev/core', () => ({
  // The client, contact and property selects read through useInfiniteList; none is needed here.
  useInfiniteList: () => ({
    query: {
      data: { pages: [{ data: [] }] },
      hasNextPage: false,
      isFetchingNextPage: false,
      isFetching: false,
      fetchNextPage: vi.fn(),
    },
  }),
  useList: () => ({
    query: { isLoading: false },
    result: {
      data: [
        {
          cleaner_id: 'k1',
          cleaners: { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
        },
      ],
    },
  }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useCreateCleaningJob', () => ({
  useCreateCleaningJob: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({
    timeZone: 'America/Edmonton',
    isLoaded: true,
    save: vi.fn(),
    isSaving: false,
  }),
}))

const OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Maids in Pink', value: 'co2' },
  ],
}

beforeEach(() => {
  useSelect.mockImplementation((args: { resource: string }) => ({
    selectProps: { options: OPTIONS[args.resource] ?? [], showSearch: true },
  }))
})

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByLabelText(label))
  await userEvent.click(await screen.findByTitle(option))
}

describe('CleaningJobCreate: assign cleaners', () => {
  it('asks to choose a company first and lists no cleaners until one is chosen', () => {
    render(<CleaningJobCreate />)
    expect(screen.getByText('Assign cleaners')).toBeInTheDocument()
    expect(screen.getByText('Choose a company first')).toBeInTheDocument()
    expect(screen.queryByText('Zed Adams')).not.toBeInTheDocument()
  })

  it("lists the chosen company's cleaners, with nobody assigned at first", async () => {
    render(<CleaningJobCreate />)
    await choose('Company', 'The Tidy Team')
    expect(await screen.findByText('Zed Adams')).toBeInTheDocument()
    expect(screen.getByText('No cleaners assigned yet')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Cleaners who work for The Tidy Team. marks the preferred cleaners of the client',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText('Choose a company first.')).not.toBeInTheDocument()
  })

  it('clears the assigned cleaners when the company changes', async () => {
    render(<CleaningJobCreate />)
    await choose('Company', 'The Tidy Team')
    await userEvent.click(await screen.findByText('Zed Adams'))
    await userEvent.click(screen.getByRole('button', { name: /Add/ }))
    expect(screen.queryByText('No cleaners assigned yet')).not.toBeInTheDocument()

    await choose('Company', 'Maids in Pink')
    expect(await screen.findByText('No cleaners assigned yet')).toBeInTheDocument()
  })
})
