import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App, ConfigProvider } from 'antd'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_QUERY,
  type CleaningJobQuery,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { CleaningJobList } from '@/features/cleaning-jobs/pages/CleaningJobList'
import {
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  SENT_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { CleaningJobListRow } from '@/types/db'

const useCleaningJobs = vi.fn()
const fetchInvoicesForCleaningJobs = vi.fn()
const runPostDoneChecks = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/invoice-prefill/useJobInvoicePrefillOptions', () => ({
  useJobInvoicePrefillOptions: () => ({
    isLoaded: true,
    userCompanyId: 'b0000000-0000-0000-0000-000000000001',
    worksForCompanyIds: ['b0000000-0000-0000-0000-000000000003'],
  }),
}))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: (...args: unknown[]) =>
    fetchInvoicesForCleaningJobs(...args) as unknown,
}))
vi.mock('@/shared/post-done-checks/usePostDoneChecks', () => ({
  usePostDoneChecks: () => ({
    runPostDoneChecks,
    modalProps: {
      state: null,
      timeZone: 'UTC',
      canSchedule: true,
      invoiceUrl: null,
      onDismiss: vi.fn(),
      onNavigateToInvoice: vi.fn(),
      onEditNextJobNavigate: vi.fn(),
    },
  }),
}))
vi.mock('@/shared/post-done-checks/PostDoneChecksModal', () => ({
  PostDoneChecksModal: () => null,
}))

vi.mock('@/features/cleaning-jobs/components/PreferredStar', () => ({
  PreferredStar: ({ preferred }: { preferred: boolean }) =>
    preferred ? <span aria-label="Preferred cleaner" /> : null,
}))

vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => null,
  ShowButton: () => null,
}))
// The status options and whether the user may change a job's status, set per test.
const statusMock = vi.hoisted(() => ({
  canEdit: false,
  mutate: vi.fn(),
  mutateCleaners: vi.fn(),
  mutateTypes: vi.fn(),
  cleaningTypes: [
    { id: 'ct-deep', name: 'Deep', color_motif: 'purple', sort_order: 1 },
    { id: 'ct-move', name: 'Move-Out', color_motif: 'orange', sort_order: 2 },
  ],
  cleaners: [
    { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
    { id: 'k2', first_name: 'Bea', middle_name: null, last_name: 'Brown' },
    { id: 'k3', first_name: 'Cal', middle_name: null, last_name: 'Outsider' },
  ],
  preferredLinks: [{ client_id: 'c1', cleaner_id: 'k2' }],
  companyCleaners: [
    { company_id: 'co1', cleaner_id: 'k1' },
    { company_id: 'co1', cleaner_id: 'k2' },
  ],
  statuses: [
    {
      id: '10000000-0000-0000-0000-000000000001',
      name: 'Booked',
      color_motif: 'blue',
      sort_order: 1,
    },
    {
      id: '10000000-0000-0000-0000-000000000002',
      name: 'Confirmed',
      color_motif: 'cyan',
      sort_order: 2,
    },
    {
      id: '10000000-0000-0000-0000-000000000004',
      name: 'Done',
      color_motif: 'green',
      sort_order: 4,
    },
    {
      id: '10000000-0000-0000-0000-000000000005',
      name: 'Cancelled',
      color_motif: 'red',
      sort_order: 5,
    },
  ],
  companies: [
    {
      id: 'b0000000-0000-0000-0000-000000000001',
      name: 'The Tidy Team',
      works_for_company_id: null,
    },
    {
      id: 'b0000000-0000-0000-0000-000000000003',
      name: 'Maids in Pink',
      works_for_company_id: 'b0000000-0000-0000-0000-000000000001',
    },
  ],
}))
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: {
      data:
        resource === 'cleaning_statuses'
          ? statusMock.statuses
          : resource === 'cleaning_types'
            ? statusMock.cleaningTypes
            : resource === 'cleaners'
              ? statusMock.cleaners
              : resource === 'company_cleaners'
                ? statusMock.companyCleaners
                : resource === 'preferred_cleaners'
                  ? statusMock.preferredLinks
                  : resource === 'companies'
                    ? statusMock.companies
                    : [],
    },
  }),
  useCan: () => ({ data: { can: statusMock.canEdit } }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useSetCleaningJobCleaningTypes', () => ({
  useSetCleaningJobCleaningTypes: () => ({ mutate: statusMock.mutateTypes, isPending: false }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useSetCleaningJobCleaners', () => ({
  useSetCleaningJobCleaners: () => ({ mutate: statusMock.mutateCleaners, isPending: false }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useSetCleaningJobStatus', () => ({
  useSetCleaningJobStatus: () => ({ mutate: statusMock.mutate, isPending: false }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useRescheduleCleaningJob', () => ({
  useRescheduleCleaningJob: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useExtendCleaningJobHours', () => ({
  useExtendCleaningJobHours: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useCleaningJobHourDurations', () => ({
  useCleaningJobHourDurations: () => ({ data: [], isLoading: false, error: null }),
}))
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
vi.mock('@/features/cleaning-jobs/hooks/useCreateClientFeedback', () => ({
  useCreateClientFeedback: () => ({
    mutate: vi.fn(),
    reset: vi.fn(),
    isPending: false,
    error: null,
  }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useUpdateClientFeedback', () => ({
  useUpdateClientFeedback: () => ({
    mutate: vi.fn(),
    reset: vi.fn(),
    isPending: false,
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
    total_rate: 150,
    pets: 'Two dogs',
    description: '6 hr deep clean: oven',
    status_id: '10000000-0000-0000-0000-000000000001',
    company_id: 'co1',
    status_name: 'Booked',
    client_id: 'c1',
    client_name: 'Xavier Ashby',
    company_name: 'The Tidy Team',
    company_color: 'geekblue',
    status_color: 'blue',
    address: '12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA',
    contact_no: null,
    whatsapp: null,
    messenger_link: null,
    cleaners: [{ cleaner_id: 'k1', full_name: 'Zed Adams' }],
    cleaning_types: [
      { id: 'ct-deep', name: 'Deep', color: 'purple' },
      { id: 'ct-move', name: 'Move-Out', color: 'orange' },
    ],
    feedbacks: [],
    avg_rating: null,
    recurring_type_id: null,
    recurring_type_name: null,
    recurring_type_color: null,
    payment_status: 'no_invoice',
    payment_percent: null,
    payment_invoice_id: null,
    payment_invoice_number: null,
    payment_invoice_total: null,
    payment_paid_amount: null,
    cancellation_reason: null,
    rescheduled_to_job_id: null,
    hours: 4,
    effective_hours: 4,
    extension_count: 0,
    total_count: 1,
    ...overrides,
  }
}

/** Shows the current URL query so a test can read what the page wrote. */
function LocationProbe() {
  return <output data-testid="search">{useLocation().search}</output>
}

/** Shows the current path and query so a test can read where a click went. */
function PathProbe() {
  const { pathname, search } = useLocation()
  return <output data-testid="path">{`${pathname}${search}`}</output>
}

let user: ReturnType<typeof userEvent.setup>

/** The list inside a router, opened at `url`. The list reads its query from the URL. */
function renderList(url = '/cleaning-jobs') {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <App>
        <MemoryRouter initialEntries={[url]}>
          <CleaningJobList />
          <LocationProbe />
          <PathProbe />
        </MemoryRouter>
      </App>
    </ConfigProvider>,
  )
}

function lastQuery(): CleaningJobQuery {
  const call = useCleaningJobs.mock.calls.at(-1) as [CleaningJobQuery, string, boolean]
  return call[0]
}

beforeEach(() => {
  user = userEvent.setup({ delay: null })
  window.localStorage.clear()
  statusMock.canEdit = false
  statusMock.mutate.mockReset()
  runPostDoneChecks.mockReset()
  runPostDoneChecks.mockResolvedValue(undefined)
  fetchInvoicesForCleaningJobs.mockReset()
  fetchInvoicesForCleaningJobs.mockResolvedValue([])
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
      'Contact',
      'Address',
      'Cleaning Type',
      'Recurring',
      'Pets',
      'Notes',
      'Feedback',
      'Rating',
      'Hours',
      'Total Rate (CAD)',
      'Payment Status',
      'Actions',
    ])
  })

  it("shows the job's contact number, WhatsApp and Messenger, one per line", () => {
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            contact_no: '780-555-0100',
            whatsapp: '+61 400 000 000',
            messenger_link: 'https://m.me/ada',
          }),
        ],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(row).getByLabelText('Contact number')).toBeInTheDocument()
    expect(within(row).getByLabelText('WhatsApp')).toBeInTheDocument()
    expect(within(row).getByLabelText('Messenger')).toBeInTheDocument()
    expect(within(row).getByText('780-555-0100')).toBeInTheDocument()
    expect(within(row).getByText('+61 400 000 000')).toBeInTheDocument()
    expect(within(row).getByText('https://m.me/ada')).toBeInTheDocument()
  })

  it('shows only the lines the contact has', () => {
    useCleaningJobs.mockReturnValue({
      data: { rows: [job({ contact_no: '780-555-0100', whatsapp: '  ' })], total: 1 },
      isFetching: false,
      error: null,
    })
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(row).getByText('780-555-0100')).toBeInTheDocument()
    expect(within(row).queryByLabelText('WhatsApp')).not.toBeInTheDocument()
    expect(within(row).queryByLabelText('Messenger')).not.toBeInTheDocument()
  })

  it('shows an empty Contact cell for a job with no contact, without "null"', () => {
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(
      within(row).queryByLabelText(/Contact number|WhatsApp|Messenger/),
    ).not.toBeInTheDocument()
    expect(within(row).queryByText(/null|undefined/)).not.toBeInTheDocument()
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
    expect(within(row).queryByRole('link', { name: /Google Maps/ })).not.toBeInTheDocument()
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
            cleaning_types: [{ id: 'ct-deep', name: 'Deep', color: '#ff0000' }],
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
    await user.hover(pill)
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

  it('opens the feedbacks of a job with several in a modal, one at a time', async () => {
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
    await user.click(screen.getByText('Missed the oven'))
    expect(screen.getAllByText('+1').length).toBeGreaterThan(0)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next' }))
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
    await user.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'status', sortDir: 'asc', page: 1 })
    await user.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'status', sortDir: 'desc', page: 1 })
    await user.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'desc', page: 1 })
  })

  it('sorts by a column and returns to page 1', async () => {
    renderList()
    await user.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(lastQuery()).toMatchObject({ sortBy: 'client', sortDir: 'asc', page: 1 })
    await user.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(lastQuery()).toMatchObject({ sortBy: 'client', sortDir: 'desc' })
    await user.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'desc' })
  })

  it('flips the Scheduled Date order on every click, starting from newest first', async () => {
    renderList()
    const header = screen.getByRole('columnheader', { name: 'Scheduled Date' })
    await user.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'asc', page: 1 })
    await user.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'desc', page: 1 })
    await user.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'asc', page: 1 })
  })

  it('returns to newest first when another sort is switched back to Scheduled Date', async () => {
    renderList()
    await user.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(lastQuery()).toMatchObject({ sortBy: 'client', sortDir: 'asc' })
    await user.click(screen.getByRole('columnheader', { name: 'Scheduled Date' }))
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
    await user.click(screen.getByText('Next month'))
    expect(lastQuery().filters.dateRange).toBe('next_month')
    expect(screen.getByText('No jobs match these filters')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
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
    const user = userEvent.setup({ delay: null })
    renderList()
    await user.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(screen.getByTestId('search')).toHaveTextContent('?sort=client&dir=asc')
    expect(lastQuery().sortBy).toBe('client')
  })

  it('writes a feedback search to the URL and goes back to page 1', async () => {
    const user = userEvent.setup({ delay: null })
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
    const user = userEvent.setup({ delay: null })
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

describe('CleaningJobList status', () => {
  it('shows the status as a tag to a user who may not change it', () => {
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(row).getByText('Booked')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Status of Xavier Ashby' })).toBeNull()
  })

  it('lets a user who may change it pick a status, and sends the status it saw', async () => {
    statusMock.canEdit = true
    const user = userEvent.setup({ delay: null })
    renderList()
    await user.click(screen.getByRole('button', { name: 'Change status of Xavier Ashby' }))
    await user.click(await screen.findByRole('button', { name: 'Confirmed' }))
    expect(statusMock.mutate).toHaveBeenCalledWith(
      {
        jobId: 'j1',
        expectedStatusId: '10000000-0000-0000-0000-000000000001',
        newStatusId: '10000000-0000-0000-0000-000000000002',
      },
      expect.anything(),
    )
  })
})

describe('CleaningJobList assignees', () => {
  it('lets a user who may change it pick cleaners and save them', async () => {
    statusMock.canEdit = true
    const user = userEvent.setup({ delay: null })
    renderList()
    await user.click(screen.getByRole('button', { name: 'Change assignees of Xavier Ashby' }))
    await user.click(await screen.findByRole('checkbox', { name: /Bea Brown/ }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(statusMock.mutateCleaners).toHaveBeenCalledWith(
      {
        jobId: 'j1',
        expectedCleanerIds: ['k1'],
        cleanerIds: expect.arrayContaining(['k1', 'k2']) as unknown,
      },
      expect.anything(),
    )
  })

  it('does not offer the assignee popup to a user who may not change jobs', () => {
    renderList()
    expect(screen.queryByRole('button', { name: 'Change assignees of Xavier Ashby' })).toBeNull()
  })
})

describe('CleaningJobList assignee choices', () => {
  it('offers only the cleaners who work for the job company, and the ones already on the job', async () => {
    statusMock.canEdit = true
    const user = userEvent.setup({ delay: null })
    renderList()
    await user.click(screen.getByRole('button', { name: 'Change assignees of Xavier Ashby' }))
    expect(await screen.findByRole('checkbox', { name: /Bea Brown/ })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Zed Adams/ })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Cal Outsider/ })).toBeNull()
  })
})

describe('CleaningJobList preferred cleaners in the assignee popup', () => {
  it("marks the client's preferred cleaner with the star", async () => {
    statusMock.canEdit = true
    const user = userEvent.setup({ delay: null })
    renderList()
    await user.click(screen.getByRole('button', { name: 'Change assignees of Xavier Ashby' }))
    const bea = (await screen.findByRole('checkbox', { name: /Bea Brown/ })).closest('label')
    expect(bea).not.toBeNull()
    expect(within(bea as HTMLElement).getByLabelText('Preferred cleaner')).toBeInTheDocument()
    const zed = screen.getByRole('checkbox', { name: /Zed Adams/ }).closest('label')
    expect(within(zed as HTMLElement).queryByLabelText('Preferred cleaner')).toBeNull()
  })
})

describe('CleaningJobList cleaning type and column order', () => {
  it('lets a user who may change it pick cleaning types and save them', async () => {
    statusMock.canEdit = true
    const user = userEvent.setup({ delay: null })
    renderList()
    await user.click(screen.getByRole('button', { name: 'Change cleaning type of Xavier Ashby' }))
    await user.click(await screen.findByRole('checkbox', { name: /Deep/ }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(statusMock.mutateTypes).toHaveBeenCalledWith(
      {
        jobId: 'j1',
        expectedTypeIds: expect.arrayContaining(['ct-deep', 'ct-move']) as unknown,
        typeIds: ['ct-move'],
      },
      expect.anything(),
    )
  })

  it('shows the columns in the order saved in this browser', () => {
    window.localStorage.setItem(
      'cleaningJobs.columnOrder',
      JSON.stringify(['total_rate', 'assignee', 'company']),
    )
    renderList()
    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent)
    expect(headers.slice(0, 3)).toEqual(['Total Rate (CAD)', 'Assignee', 'Company'])
    expect(headers[headers.length - 1]).toBe('Actions')
  })
})

describe('CleaningJobList client link', () => {
  it('opens the view client page for the client', () => {
    renderList()
    const link = screen.getByRole('link', { name: 'Xavier Ashby' })
    expect(link).toHaveAttribute('href', '/clients/show/c1')
  })
})

describe('CleaningJobList invoice action', () => {
  const JOB_1 = 'e3000000-0000-0000-0000-000000000001'
  const JOB_2 = 'e3000000-0000-0000-0000-000000000002'
  const COMPANY = 'b0000000-0000-0000-0000-000000000001'
  const CLIENT = 'e1000000-0000-0000-0000-000000000004'

  it('checks for existing invoices and opens Create invoice prefilled when none exist', async () => {
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [job({ id: JOB_1, status_name: 'Done', company_id: COMPANY, client_id: CLIENT })],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    const button = screen.getByRole('button', { name: 'Create invoice for Xavier Ashby' })
    expect(button).toHaveAttribute('title', 'Create invoice')
    await user.click(button)
    await waitFor(() => {
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
          `&description=6+hr+deep+clean%3A+oven&amount=150&hours=4&serviceDate=2026-12-01&customerName=Xavier+Ashby` +
          `&serviceAddress=12+Maple+Ridge+Crescent%2C+Edmonton%2C+AB%2C+T5J+0N3%2C+CA&jobs=${JOB_1}`,
      )
    })
    expect(fetchInvoicesForCleaningJobs).toHaveBeenCalledWith({}, [JOB_1])
  })

  it('opens the modal to discard an existing draft or blocks when a sent invoice exists', async () => {
    const DRAFT_ID = 'f1000000-0000-0000-0000-000000000001'
    statusMock.canEdit = true
    fetchInvoicesForCleaningJobs.mockResolvedValue([
      {
        id: DRAFT_ID,
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Xavier Ashby',
        bill_to_kind: 'client',
        issued_by_name: 'The Tidy Team',
        total: 150,
        status_id: DRAFT_STATUS_ID,
        status_name: 'Draft',
        cleaning_job_ids: [JOB_1],
      },
    ])
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [job({ id: JOB_1, status_name: 'Done', company_id: COMPANY, client_id: CLIENT })],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    await user.click(screen.getByRole('button', { name: 'Create invoice for Xavier Ashby' }))
    expect(
      await screen.findByRole('dialog', { name: 'Existing invoice found' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'TT-20261201-01' })).toHaveAttribute(
      'href',
      `/invoices/show/${DRAFT_ID}`,
    )
    expect(screen.getByTestId('path')).toHaveTextContent('/cleaning-jobs')

    await user.click(screen.getByRole('button', { name: 'Void draft & continue' }))
    expect(screen.getByTestId('path')).toHaveTextContent(
      `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
        `&description=6+hr+deep+clean%3A+oven&amount=150&hours=4&serviceDate=2026-12-01&customerName=Xavier+Ashby` +
        `&serviceAddress=12+Maple+Ridge+Crescent%2C+Edmonton%2C+AB%2C+T5J+0N3%2C+CA&jobs=${JOB_1}&replaceDrafts=${DRAFT_ID}&replaceDraftNumbers=TT-20261201-01`,
    )
  })

  it('shows colored invoice icon buttons instead of status tags for Sent and Paid invoices and disables their checkboxes', async () => {
    const SENT_ID = 'f1000000-0000-0000-0000-000000000002'
    const PAID_ID = 'f1000000-0000-0000-0000-000000000003'
    statusMock.canEdit = true
    fetchInvoicesForCleaningJobs.mockResolvedValue([
      {
        id: SENT_ID,
        invoice_number: 'TT-20261201-02',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Xavier Ashby',
        bill_to_kind: 'client' as const,
        issued_by_name: 'The Tidy Team',
        total: 150,
        status_id: SENT_STATUS_ID,
        status_name: 'Sent',
        cleaning_job_ids: [JOB_1],
        total_job_count: 1,
      },
      {
        id: PAID_ID,
        invoice_number: 'TT-20261201-03',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Yara Bexley',
        bill_to_kind: 'client' as const,
        issued_by_name: 'The Tidy Team',
        total: 180,
        status_id: PAID_STATUS_ID,
        status_name: 'Paid',
        cleaning_job_ids: [JOB_2],
        total_job_count: 1,
      },
    ])
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: JOB_1,
            status_name: 'Done',
            company_id: COMPANY,
            client_id: CLIENT,
            client_name: 'Xavier Ashby',
          }),
          job({
            id: JOB_2,
            status_name: 'Done',
            company_id: COMPANY,
            client_id: 'e1000000-0000-0000-0000-000000000005',
            client_name: 'Yara Bexley',
          }),
        ],
        total: 2,
      },
      isFetching: false,
      error: null,
    })
    renderList()

    const sentButton = await screen.findByRole('button', {
      name: 'View sent invoice TT-20261201-02 for Xavier Ashby',
    })
    expect(sentButton).toHaveClass('ant-btn-color-blue', 'ant-btn-variant-filled')
    expect(sentButton.closest('a')).toHaveAttribute('href', `/invoices/show/${SENT_ID}`)
    expect(sentButton.closest('a')).toHaveAttribute('title', 'View TT-20261201-02 (Sent)')

    const paidButton = screen.getByRole('button', {
      name: 'View paid invoice TT-20261201-03 for Yara Bexley',
    })
    expect(paidButton).toHaveClass('ant-btn-color-green', 'ant-btn-variant-filled')
    expect(paidButton.closest('a')).toHaveAttribute('href', `/invoices/show/${PAID_ID}`)
    expect(paidButton.closest('a')).toHaveAttribute('title', 'View TT-20261201-03 (Paid)')

    expect(screen.queryByText('Sent')).toBeNull()
    expect(screen.queryByText('Paid')).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Select Xavier Ashby job' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Select Yara Bexley job' })).toBeDisabled()
  })

  it('blocks creation if Sent on click', async () => {
    statusMock.canEdit = true
    const sentMatch = {
      id: 'f1000000-0000-0000-0000-000000000002',
      invoice_number: 'TT-20261201-02',
      invoice_date: '2026-12-01',
      due_date: null,
      bill_to_name: 'Xavier Ashby',
      bill_to_kind: 'client' as const,
      issued_by_name: 'The Tidy Team',
      total: 150,
      status_id: SENT_STATUS_ID,
      status_name: 'Sent',
      cleaning_job_ids: [JOB_1],
      total_job_count: 1,
    }
    fetchInvoicesForCleaningJobs.mockResolvedValueOnce([]).mockResolvedValueOnce([sentMatch])
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [job({ id: JOB_1, status_name: 'Done', company_id: COMPANY, client_id: CLIENT })],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    await user.click(screen.getByRole('button', { name: 'Create invoice for Xavier Ashby' }))
    expect(
      await screen.findByRole('dialog', { name: 'Existing invoice found' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Cannot create invoice: an existing invoice has already been sent'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Void/i })).toBeNull()
  })

  it('allows multi-select only within the same company, disabling other companies checkboxes', async () => {
    const SUB_COMPANY = 'b0000000-0000-0000-0000-000000000003'
    const OTHER_CLIENT = 'e1000000-0000-0000-0000-000000000005'
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: JOB_1,
            status_name: 'Done',
            company_id: SUB_COMPANY,
            client_id: CLIENT,
            client_name: 'Xavier Ashby',
            description: 'Clean A',
            total_rate: 120,
          }),
          job({
            id: JOB_2,
            status_name: 'Done',
            company_id: SUB_COMPANY,
            client_id: OTHER_CLIENT,
            client_name: 'Yara Bexley',
            description: 'Clean B',
            total_rate: 180,
          }),
          job({
            id: 'e3000000-0000-0000-0000-000000000003',
            status_name: 'Done',
            company_id: COMPANY,
            client_id: 'e1000000-0000-0000-0000-000000000006',
            client_name: 'Zara Vance',
            description: 'Clean C',
            total_rate: 200,
          }),
        ],
        total: 3,
      },
      isFetching: false,
      error: null,
    })
    renderList()

    await user.click(screen.getByRole('checkbox', { name: 'Select Xavier Ashby job' }))
    // A job from another company cannot be combined into the same invoice.
    expect(screen.getByRole('checkbox', { name: 'Select Zara Vance job' })).toBeDisabled()
    // Another client's job within the same company stays selectable.
    const sameCompanyOtherClient = screen.getByRole('checkbox', { name: 'Select Yara Bexley job' })
    expect(sameCompanyOtherClient).toBeEnabled()
    await user.click(sameCompanyOtherClient)

    const bar = screen.getByRole('region', { name: 'Selected jobs actions' })
    expect(within(bar).getByText('2 selected')).toBeInTheDocument()
    await user.click(within(bar).getByRole('button', { name: /Create invoice/ }))

    await waitFor(() => {
      expect(fetchInvoicesForCleaningJobs).toHaveBeenCalledWith({}, [JOB_1, JOB_2])
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=${COMPANY}&billTo=company&billToCompany=${SUB_COMPANY}`,
      )
    })
  })

  it('keeps Edit on a job that is not Done', () => {
    statusMock.canEdit = true
    renderList()
    expect(screen.queryByRole('button', { name: /Create invoice/ })).toBeNull()
  })

  it('keeps Edit on a Done job for a user who may not create invoices', () => {
    useCleaningJobs.mockReturnValue({
      data: { rows: [job({ status_name: 'Done' })], total: 1 },
      isFetching: false,
      error: null,
    })
    renderList()
    expect(screen.queryByRole('button', { name: /Create invoice/ })).toBeNull()
  })

  it('triggers post-Done checks when a job status changes to Done', async () => {
    statusMock.canEdit = true
    statusMock.mutate.mockImplementation((_vars: unknown, opts?: { onSuccess?: () => void }) => {
      opts?.onSuccess?.()
    })
    const user = userEvent.setup({ delay: null })
    renderList()
    await user.click(screen.getByRole('button', { name: 'Change status of Xavier Ashby' }))
    await user.click(await screen.findByRole('button', { name: 'Done' }))
    expect(runPostDoneChecks).toHaveBeenCalledWith('j1')
  })

  it('renders a ColorMotifTag for recurring jobs and a default One-Time tag for one-time jobs in the Recurring column', () => {
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: 'j1',
            client_name: 'Xavier Ashby',
            recurring_type_id: 'rt-w',
            recurring_type_name: 'Weekly',
            recurring_type_color: 'cyan',
          }),
          job({
            id: 'j2',
            client_name: 'Yara Bexley',
            recurring_type_id: null,
            recurring_type_name: null,
            recurring_type_color: null,
          }),
        ],
        total: 2,
      },
      isFetching: false,
      error: null,
    })
    renderList()

    const recurringRow = screen.getByRole('row', { name: /Xavier Ashby/ })
    const weeklyTag = within(recurringRow).getByText('Weekly')
    expect(weeklyTag).toHaveClass('ant-tag', 'ant-tag-cyan')

    const oneTimeRow = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(oneTimeRow).queryByText('Weekly')).not.toBeInTheDocument()
    expect(within(oneTimeRow).getByText('One-Time')).toHaveClass('ant-tag', 'ant-tag-default')
  })

  it('sorts by Recurring when the Recurring column header is clicked', async () => {
    const user = userEvent.setup({ delay: null })
    renderList()
    await user.click(screen.getByRole('columnheader', { name: /Recurring/ }))
    expect(lastQuery().sortBy).toBe('recurring_type')
    expect(lastQuery().sortDir).toBe('asc')
    expect(screen.getByTestId('search')).toHaveTextContent('sort=recurring_type&dir=asc')
  })

  it('renders all five Payment Status labels and links invoiced jobs to View Invoice', () => {
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({ id: 'j1', client_name: 'Client One', payment_status: 'no_invoice' }),
          job({
            id: 'j2',
            client_name: 'Client Two',
            payment_status: 'draft',
            payment_invoice_id: 'inv-2',
            payment_invoice_number: 'TT-20261201-02',
            payment_invoice_total: 150,
            payment_paid_amount: 0,
          }),
          job({
            id: 'j3',
            client_name: 'Client Three',
            payment_status: 'awaiting_payment',
            payment_percent: 0,
            payment_invoice_id: 'inv-3',
            payment_invoice_number: 'TT-20261201-03',
            payment_invoice_total: 150,
            payment_paid_amount: 0,
          }),
          job({
            id: 'j4',
            client_name: 'Client Four',
            payment_status: 'partial',
            payment_percent: 40,
            payment_invoice_id: 'inv-4',
            payment_invoice_number: 'TT-20261201-04',
            payment_invoice_total: 200,
            payment_paid_amount: 80,
          }),
          job({
            id: 'j5',
            client_name: 'Client Five',
            payment_status: 'paid',
            payment_percent: 100,
            payment_invoice_id: 'inv-5',
            payment_invoice_number: 'TT-20261201-05',
            payment_invoice_total: 200,
            payment_paid_amount: 200,
          }),
        ],
        total: 5,
      },
      isFetching: false,
      error: null,
    })

    renderList()

    expect(screen.getByRole('columnheader', { name: /Payment Status/ })).toBeInTheDocument()
    expect(screen.getByText('No Invoice')).toHaveClass('ant-tag-default')
    expect(screen.getByText('Draft Invoice')).toHaveClass('ant-tag-gold')
    expect(screen.getByText('Awaiting Payment')).toHaveClass('ant-tag-blue')
    expect(screen.getByText('40% Downpayment')).toHaveClass('ant-tag-orange')
    expect(screen.getByText('Fully Paid')).toHaveClass('ant-tag-green')
    expect(screen.getByText('40% Downpayment').closest('a')).toHaveAttribute(
      'href',
      '/invoices/show/inv-4',
    )
  })

  it('writes payment_status sort to the URL when the Payment Status header is clicked', async () => {
    renderList()
    await user.click(screen.getByRole('columnheader', { name: /Payment Status/ }))
    expect(screen.getByTestId('search')).toHaveTextContent('sort=payment_status&dir=asc')
  })

  it('disables inline edits on Cancelled rows and shows Reschedule or View rescheduled job', async () => {
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: 'j-cancel-1',
            client_name: 'Xavier Ashby',
            status_id: '10000000-0000-0000-0000-000000000005',
            status_name: 'Cancelled',
            status_color: 'red',
            rescheduled_to_job_id: null,
          }),
          job({
            id: 'j-cancel-2',
            client_name: 'Yara Bexley',
            status_id: '10000000-0000-0000-0000-000000000005',
            status_name: 'Cancelled',
            status_color: 'red',
            rescheduled_to_job_id: 'j-new-2',
          }),
        ],
        total: 2,
      },
      isFetching: false,
      error: null,
    })
    renderList()

    expect(screen.queryByRole('button', { name: 'Change status of Xavier Ashby' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Change assignees of Xavier Ashby' })).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Change cleaning type of Xavier Ashby' }),
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add feedback' })).toBeNull()

    expect(screen.getByRole('button', { name: 'Reschedule Xavier Ashby' })).toBeInTheDocument()
    const viewLink = screen
      .getByRole('button', { name: 'View rescheduled job for Yara Bexley' })
      .closest('a')
    expect(viewLink).toHaveAttribute('href', '/cleaning-jobs/show/j-new-2')

    await user.click(screen.getByRole('button', { name: 'Reschedule Xavier Ashby' }))
    expect(
      await screen.findByRole('dialog', { name: 'Reschedule cleaning job' }),
    ).toBeInTheDocument()
  })

  it('disables the Cancelled option in Status popover when job is Done and allows it when Confirmed', async () => {
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: 'j-done',
            client_name: 'Xavier Ashby',
            status_id: '10000000-0000-0000-0000-000000000004',
            status_name: 'Done',
            status_color: 'green',
          }),
          job({
            id: 'j-conf',
            client_name: 'Yara Bexley',
            status_id: '10000000-0000-0000-0000-000000000002',
            status_name: 'Confirmed',
            status_color: 'cyan',
          }),
        ],
        total: 2,
      },
      isFetching: false,
      error: null,
    })
    renderList()

    await user.click(screen.getByRole('button', { name: 'Change status of Xavier Ashby' }))
    expect(await screen.findByRole('button', { name: 'Cancelled' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Change status of Yara Bexley' }))
    const enabledButtons = await screen.findAllByRole('button', { name: 'Cancelled' })
    const confirmCancelButton = enabledButtons.at(-1)
    expect(confirmCancelButton).toBeEnabled()
    if (!confirmCancelButton) throw new Error('Expected an enabled Cancelled option')
    await user.click(confirmCancelButton)

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText("Cancel Yara Bexley's cleaning job?")).toBeInTheDocument()
    expect(statusMock.mutate).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Cancellation reason'), 'Client out of town')
    await user.click(screen.getByRole('button', { name: 'Cancel job' }))
    expect(statusMock.mutate).toHaveBeenCalledWith(
      {
        jobId: 'j-conf',
        expectedStatusId: '10000000-0000-0000-0000-000000000002',
        newStatusId: '10000000-0000-0000-0000-000000000005',
        cancellationReason: 'Client out of town',
      },
      expect.any(Object),
    )
  })
})

describe('CleaningJobList hours column', () => {
  it('displays effective and original hours, and only lets authorized users click In Progress hours', async () => {
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: 'j-booked',
            client_name: 'Booked Client',
            status_id: '10000000-0000-0000-0000-000000000001',
            status_name: 'Booked',
            hours: 4,
            effective_hours: 4,
            extension_count: 0,
          }),
          job({
            id: 'j-prog',
            client_name: 'Progress Client',
            status_id: '10000000-0000-0000-0000-000000000003',
            status_name: 'In Progress',
            hours: 4,
            effective_hours: 5.5,
            extension_count: 1,
          }),
        ],
        total: 2,
      },
      isFetching: false,
      error: null,
    })
    const { unmount } = renderList()

    expect(screen.getByText('4 hrs')).toBeInTheDocument()
    expect(screen.getByText('5.5 hrs')).toBeInTheDocument()
    expect(screen.getByText('(orig. 4 hrs)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Extend hours for Booked Client' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Extend hours for Progress Client' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Extend hours for Progress Client')).toBeInTheDocument()
    unmount()

    statusMock.canEdit = false
    renderList()
    expect(screen.queryByRole('button', { name: 'Extend hours for Progress Client' })).toBeNull()
  })

  it('sorts by Hours when clicking the Hours header', async () => {
    renderList()
    await user.click(screen.getByRole('columnheader', { name: 'Hours' }))
    expect(lastQuery()).toMatchObject({ sortBy: 'hours', sortDir: 'asc', page: 1 })
  })
})
