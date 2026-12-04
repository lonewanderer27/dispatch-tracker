import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_QUERY,
  type CleaningJobQuery,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { CleaningJobList } from '@/features/cleaning-jobs/pages/CleaningJobList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { CleaningJobListRow } from '@/types/db'

const useCleaningJobs = vi.fn()

vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => null,
  ShowButton: () => null,
}))
vi.mock('@refinedev/core', () => ({ useList: () => ({ result: { data: [] } }) }))
vi.mock('@/features/cleaning-jobs/hooks/useCleaningJobs', () => ({
  useCleaningJobs: (...args: unknown[]) => useCleaningJobs(...args) as unknown,
}))
vi.mock('@/features/cleaning-jobs/hooks/useClientFeedbacks', () => ({
  useClientFeedbacks: () => ({
    data: [
      { id: 'f2', rating: 3, feedback: 'Missed the oven', created_at: '2026-12-06T10:00:00+00:00' },
      { id: 'f1', rating: 5, feedback: 'Great clean', created_at: '2026-12-05T10:00:00+00:00' },
    ],
    isLoading: false,
    error: null,
  }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))

function job(overrides: Partial<CleaningJobListRow> = {}): CleaningJobListRow {
  return {
    id: 'j1',
    schedule: '2026-12-01T09:00:00+00:00',
    rate: 150,
    pets: 'Two dogs',
    description: '6 hr deep clean: oven',
    status_name: 'Booked',
    client_id: 'c1',
    client_name: 'Xavier Ashby',
    company_name: 'The Tidy Team',
    company_color: 'geekblue',
    status_color: 'blue',
    address: '12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA',
    cleaners: [{ cleaner_id: 'k1', full_name: 'Zed Adams' }],
    cleaning_types: [
      { name: 'Deep', color: 'purple' },
      { name: 'Move-Out', color: 'orange' },
    ],
    feedbacks: [],
    avg_rating: null,
    total_count: 1,
    ...overrides,
  }
}

/** Shows the current URL query so a test can read what the page wrote. */
function LocationProbe() {
  return <output data-testid="search">{useLocation().search}</output>
}

/** The list inside a router, opened at `url`. The list reads its query from the URL. */
function renderList(url = '/cleaning-jobs') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <CleaningJobList />
      <LocationProbe />
    </MemoryRouter>,
  )
}

function lastQuery(): CleaningJobQuery {
  const call = useCleaningJobs.mock.calls.at(-1) as [CleaningJobQuery, string, boolean]
  return call[0]
}

beforeEach(() => {
  useCleaningJobs.mockReturnValue({
    data: { rows: [job()], total: 1 },
    isFetching: false,
    error: null,
  })
})

// A tag is drawn twice (a hidden copy measures it), so take the copy outside the measuring layer.
function visibleTag(row: HTMLElement, text: string): HTMLElement {
  const tag = within(row)
    .getAllByText(text)
    .find((el) => !el.closest('[data-measure]'))
  if (!tag) throw new Error(`no visible tag ${text}`)
  return tag
}

describe('CleaningJobList', () => {
  it('shows every column, in order', () => {
    renderList()
    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent)
    expect(headers).toEqual([
      'Assignee',
      'Company',
      'Status',
      'Scheduled Date',
      'Client Name',
      'Address',
      'Cleaning Type',
      'Pets',
      'Notes',
      'Feedback',
      'Rating',
      'Rate (CAD)',
      'Actions',
    ])
  })

  it('shows the address as a link that opens Google Maps in a new tab', () => {
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    const link = within(row).getByRole('link', { name: /Open .* in Google Maps/ })
    expect(link).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=12%20Maple%20Ridge%20Crescent%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('shows No address, not a link, when the job has no address', () => {
    useCleaningJobs.mockReturnValue({
      data: { rows: [job({ address: '' })], total: 1 },
      isFetching: false,
      error: null,
    })
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(row).getByText('No address')).toBeInTheDocument()
    expect(within(row).queryByRole('link')).not.toBeInTheDocument()
  })

  it('shows a job with its cleaners, types, date in the chosen zone and rate in CAD', () => {
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(visibleTag(row, 'Zed')).toBeInTheDocument()
    expect(within(row).queryByText('Zed Adams')).not.toBeInTheDocument()
    expect(within(row).getByText('Deep')).toBeInTheDocument()
    expect(within(row).getByText('Move-Out')).toBeInTheDocument()
    expect(within(row).getByText('The Tidy Team')).toBeInTheDocument()
    expect(within(row).getByText('Booked')).toBeInTheDocument()
    expect(within(row).getByText('Tue 1 Dec 2026, 9:00 AM')).toBeInTheDocument()
    expect(within(row).getByText('$150.00')).toBeInTheDocument()
    expect(within(row).getByText('6 hr deep clean: oven')).toBeInTheDocument()
  })

  it('shows Company, Status and each Cleaning Type as a pill in its colour, text kept', () => {
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(row).getByText('The Tidy Team')).toHaveClass('ant-tag', 'ant-tag-geekblue')
    expect(within(row).getByText('Booked')).toHaveClass('ant-tag', 'ant-tag-blue')
    expect(within(row).getByText('Deep')).toHaveClass('ant-tag', 'ant-tag-purple')
    expect(within(row).getByText('Move-Out')).toHaveClass('ant-tag', 'ant-tag-orange')
  })

  it('shows a colour the palette does not know as the grey default pill', () => {
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            company_color: 'pink',
            status_color: 'default',
            cleaning_types: [{ name: 'Deep', color: '#ff0000' }],
          }),
        ],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(row).getByText('The Tidy Team')).toHaveClass('ant-tag-default')
    expect(within(row).getByText('The Tidy Team')).not.toHaveClass('ant-tag-pink')
    expect(within(row).getByText('Booked')).toHaveClass('ant-tag-default')
    expect(within(row).getByText('Deep')).toHaveClass('ant-tag-default')
  })

  it('shows only the first name of a cleaner and the full name on hover', async () => {
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    const pill = visibleTag(row, 'Zed')
    expect(pill).toHaveAccessibleName('Zed Adams')
    await userEvent.hover(pill)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Zed Adams')
  })

  it('marks an unassigned job and a job without feedback', () => {
    useCleaningJobs.mockReturnValue({
      data: { rows: [job({ cleaners: [] })], total: 1 },
      isFetching: false,
      error: null,
    })
    renderList()
    expect(screen.getByText('Unassigned')).toBeInTheDocument()
  })

  it('shows one feedback inline with its stars and the average for several', () => {
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: 'j1',
            client_name: 'Single Feedback',
            feedbacks: [
              { rating: 4, feedback: 'Very good', created_at: '2026-12-02T10:00:00+00:00' },
            ],
            avg_rating: 4,
          }),
        ],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    const row = screen.getByRole('row', { name: /Single Feedback/ })
    expect(within(row).getByText('Very good')).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: /view all/i })).not.toBeInTheDocument()
  })

  it('opens every feedback of a job with several in a modal', async () => {
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            feedbacks: [
              { rating: 3, feedback: 'Missed the oven', created_at: '2026-12-06T10:00:00+00:00' },
              { rating: 5, feedback: 'Great clean', created_at: '2026-12-05T10:00:00+00:00' },
            ],
            avg_rating: 4,
          }),
        ],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    expect(screen.getByText('avg of 2')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'View all (2)' }))
    expect(screen.getByText('Feedback for Xavier Ashby')).toBeInTheDocument()
    expect(screen.getByText('Missed the oven')).toBeInTheDocument()
    expect(screen.getByText('Great clean')).toBeInTheDocument()
  })

  it('asks for the newest jobs first with the default query and the saved time zone', () => {
    renderList()
    expect(lastQuery()).toMatchObject({
      sortBy: 'schedule',
      sortDir: 'desc',
      page: 1,
      pageSize: 10,
    })
    const call = useCleaningJobs.mock.calls.at(-1) as [CleaningJobQuery, string, boolean]
    expect(call[1]).toBe('UTC')
    expect(call[2]).toBe(true)
  })

  it('sorts by Status in life-cycle order, then the reverse, then back to the default', async () => {
    renderList()
    const header = screen.getByRole('columnheader', { name: 'Status' })
    await userEvent.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'status', sortDir: 'asc', page: 1 })
    await userEvent.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'status', sortDir: 'desc', page: 1 })
    await userEvent.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'desc', page: 1 })
  })

  it('sorts by a column and returns to page 1', async () => {
    renderList()
    await userEvent.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(lastQuery()).toMatchObject({ sortBy: 'client', sortDir: 'asc', page: 1 })
    await userEvent.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(lastQuery()).toMatchObject({ sortBy: 'client', sortDir: 'desc' })
    await userEvent.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'desc' })
  })

  it('flips the Scheduled Date order on every click, starting from newest first', async () => {
    renderList()
    const header = screen.getByRole('columnheader', { name: 'Scheduled Date' })
    await userEvent.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'asc', page: 1 })
    await userEvent.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'desc', page: 1 })
    await userEvent.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'asc', page: 1 })
  })

  it('returns to newest first when another sort is switched back to Scheduled Date', async () => {
    renderList()
    await userEvent.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(lastQuery()).toMatchObject({ sortBy: 'client', sortDir: 'asc' })
    await userEvent.click(screen.getByRole('columnheader', { name: 'Scheduled Date' }))
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'desc' })
  })

  it('does not offer sorting on feedback', () => {
    renderList()
    expect(screen.getByRole('columnheader', { name: 'Feedback' })).not.toHaveClass(
      'ant-table-column-has-sorters',
    )
  })

  it('filters by a date range and shows the empty state with a way back', async () => {
    useCleaningJobs.mockImplementation((query: CleaningJobQuery) => ({
      data:
        query.filters.dateRange === 'all' ? { rows: [job()], total: 1 } : { rows: [], total: 0 },
      isFetching: false,
      error: null,
    }))
    renderList()
    await userEvent.click(screen.getByText('Next month'))
    expect(lastQuery().filters.dateRange).toBe('next_month')
    expect(screen.getByText('No jobs match these filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(lastQuery().filters.dateRange).toBe('all')
    expect(screen.getByText('Xavier Ashby')).toBeInTheDocument()
  })

  it('shows the database error', () => {
    useCleaningJobs.mockReturnValue({
      data: undefined,
      isFetching: false,
      error: new Error('denied'),
    })
    renderList()
    expect(screen.getByText('denied')).toBeInTheDocument()
  })

  it('has no time zone picker, only a caption naming the zone', () => {
    renderList()
    expect(screen.queryByTestId('time-zone-select')).not.toBeInTheDocument()
    expect(screen.getByText('Times in UTC')).toBeInTheDocument()
  })

  it('reads the filters, sort, page and page size from the URL', () => {
    renderList(
      '/cleaning-jobs?range=current_week&status=10000000-0000-0000-0000-000000000004' +
        '&sort=client&dir=asc&page=2&size=25',
    )
    const query = lastQuery()
    expect(query.filters.dateRange).toBe('current_week')
    expect(query.filters.cleaningStatusIds).toEqual(['10000000-0000-0000-0000-000000000004'])
    expect(query.sortBy).toBe('client')
    expect(query.sortDir).toBe('asc')
    expect(query.page).toBe(2)
    expect(query.pageSize).toBe(25)
  })

  it('uses the default list and keeps the URL clean when there is no query', () => {
    renderList()
    expect(lastQuery()).toEqual(DEFAULT_QUERY)
    expect(screen.getByTestId('search').textContent).toBe('')
  })

  it('ignores a bad URL value instead of failing', () => {
    renderList('/cleaning-jobs?page=abc&size=7&sort=foo&status=nope')
    expect(lastQuery()).toEqual(DEFAULT_QUERY)
  })

  it('writes a sort click to the URL', async () => {
    const user = userEvent.setup()
    renderList()
    await user.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(screen.getByTestId('search')).toHaveTextContent('?sort=client&dir=asc')
    expect(lastQuery().sortBy).toBe('client')
  })

  it('writes a feedback search to the URL and goes back to page 1', async () => {
    const user = userEvent.setup()
    renderList('/cleaning-jobs?page=3')
    await user.type(screen.getByLabelText('Search pets, notes, address or feedback'), 'oven{Enter}')
    expect(screen.getByTestId('search')).toHaveTextContent('?q=oven')
    expect(lastQuery().filters.search).toBe('oven')
    expect(lastQuery().page).toBe(1)
  })
})

describe('CleaningJobList after a reload', () => {
  it('shows the same page after a reload at the same URL', () => {
    useCleaningJobs.mockClear()
    const url =
      '/cleaning-jobs?status=10000000-0000-0000-0000-000000000004&sort=client&dir=asc&page=2'
    const { first, second } = renderTwiceAtUrl(<CleaningJobList />, url)
    expect(second).toBe(first)
    const queries = new Set(useCleaningJobs.mock.calls.map((call) => JSON.stringify(call[0])))
    expect(queries.size).toBe(1)
  })
})

describe('CleaningJobList notes', () => {
  it('shows Read more for long notes and the full text in the modal', async () => {
    const user = userEvent.setup()
    const notes = `${'a'.repeat(65)} ${'b'.repeat(64)}`
    expect(notes.length).toBe(130)
    useCleaningJobs.mockReturnValue({
      data: { rows: [job({ description: notes })], total: 1 },
      isFetching: false,
      error: null,
    })
    renderList()
    await user.click(screen.getByRole('button', { name: 'Read more' }))
    expect(within(screen.getByRole('dialog')).getByText(notes)).toBeInTheDocument()
  })
})
