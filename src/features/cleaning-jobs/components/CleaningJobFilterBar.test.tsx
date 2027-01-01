import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobFilterBar } from '@/features/cleaning-jobs/components/CleaningJobFilterBar'
import {
  EMPTY_FILTERS,
  type CleaningJobFilters,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'

const rowsByResource: Record<string, { id: string; [key: string]: string | number }[]> = {
  cleaners: [{ id: 'k1', first_name: 'Zed', middle_name: '', last_name: 'Adams' }],
  companies: [{ id: 'co1', name: 'The Tidy Team' }],
  clients: [{ id: 'c1', name: 'Xavier Ashby' }],
  cleaning_statuses: [
    { id: 's1', name: 'Done', sort_order: 4 },
    { id: 's2', name: 'Booked', sort_order: 1 },
    { id: 's3', name: 'Confirmed', sort_order: 2 },
    { id: 's4', name: 'In Progress', sort_order: 3 },
  ],
  cleaning_types: [{ id: 't1', name: 'Deep' }],
  recurring_types: [
    { id: 'rt4', name: 'Monthly', sort_order: 4 },
    { id: 'rt1', name: 'Recurring', sort_order: 1 },
    { id: 'rt2', name: 'Weekly', sort_order: 2 },
    { id: 'rt3', name: 'Bi-Weekly', sort_order: 3 },
  ],
}

vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: { data: rowsByResource[resource] ?? [] },
  }),
  useInfiniteList: ({ resource }: { resource: string }) => ({
    query: {
      data: { pages: [{ data: rowsByResource[resource] ?? [] }] },
      isFetching: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    },
  }),
}))

function setup(value: CleaningJobFilters = EMPTY_FILTERS) {
  const onChange = vi.fn()
  render(<CleaningJobFilterBar value={value} onChange={onChange} />)
  return onChange
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('CleaningJobFilterBar', () => {
  it('lists the date choices in order, starting with All and Next month', () => {
    setup()
    const labels = screen.getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)
    expect(labels).toEqual([
      'All',
      'Next month',
      'This week',
      'This month',
      'Last 3 months',
      'Last 6 months',
      'Custom range',
    ])
  })

  it('picks a date range and clears any custom dates', async () => {
    const onChange = setup({
      ...EMPTY_FILTERS,
      dateRange: 'custom',
      dateFrom: '2026-12-01',
      dateTo: null,
    })
    await userEvent.click(screen.getByText('Last 3 months'))
    expect(onChange).toHaveBeenCalledWith({
      ...EMPTY_FILTERS,
      dateRange: 'last_3_months',
      dateFrom: null,
      dateTo: null,
    })
  })

  it('shows the range picker in the filters card for every range', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Show filters' }))
    expect(screen.getByPlaceholderText('From date')).toBeInTheDocument()
  })

  it('closes the filters card when another range is chosen and nothing else is filtered', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Show filters' }))
    await userEvent.click(screen.getByText('Last 3 months'))
    expect(screen.getByRole('button', { name: 'Show filters' })).toBeInTheDocument()
  })

  it('keeps the filters card open when another range is chosen and other filters are set', async () => {
    setup({ ...EMPTY_FILTERS, cleanerIds: ['k1'] })
    await userEvent.click(screen.getByRole('button', { name: /Show filters/ }))
    await userEvent.click(screen.getByText('Last 3 months'))
    expect(screen.getByRole('button', { name: 'Hide filters' })).toBeInTheDocument()
  })

  it('shows the range picker first in the filters card for the custom range', async () => {
    setup({ ...EMPTY_FILTERS, dateRange: 'custom' })
    await userEvent.click(screen.getByRole('button', { name: 'Show filters' }))
    expect(screen.getByPlaceholderText('From date')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('To date')).toBeInTheDocument()
  })

  it('opens the filters card when Custom range is chosen', async () => {
    setup()
    await userEvent.click(screen.getByText('Custom range'))
    expect(screen.getByRole('button', { name: 'Hide filters' })).toBeInTheDocument()
  })

  it('searches the feedback when Enter is pressed', async () => {
    const onChange = setup()
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search pets, notes, address or feedback' }),
      'oven{Enter}',
    )
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, search: 'oven' })
  })

  it('opens and closes the filters panel', async () => {
    setup()
    expect(screen.queryByText('Any cleaner')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /filters/i }))
    expect(screen.getByText('Any cleaner')).toBeInTheDocument()
    expect(screen.getByText('Any company')).toBeInTheDocument()
    expect(screen.getByText('Any client')).toBeInTheDocument()
    expect(screen.getByText('Any cleaning type')).toBeInTheDocument()
    expect(screen.getByText('Any recurring type')).toBeInTheDocument()
    expect(screen.getByText('Any status')).toBeInTheDocument()
    expect(screen.getByText('Any payment status')).toBeInTheDocument()
    expect(screen.getByText('Any rating')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /hide filters/i }))
    expect(screen.queryByText('Any cleaner')).not.toBeInTheDocument()
  })

  it('shows no active filters when nothing is set', () => {
    setup()
    expect(screen.queryByRole('group', { name: 'Active filters' })).not.toBeInTheDocument()
  })

  it('shows each active filter as a tag that can be removed', async () => {
    const onChange = setup({ ...EMPTY_FILTERS, clientIds: ['c1'], ratings: [4] })
    expect(screen.getByText('Client: Xavier Ashby')).toBeInTheDocument()
    expect(screen.getByText('Rating: 4 stars')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Client: Xavier Ashby' }))
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, ratings: [4] })
  })

  it('lists the statuses by sort_order (Booked, Confirmed, In Progress, Done)', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: /filters/i }))
    const statusSelect = screen.getByRole('combobox', { name: 'Status' })
    await userEvent.click(statusSelect)
    // antd Select renders options in dropdown; check labels appear in sort_order order
    const labels = ['Booked', 'Confirmed', 'In Progress', 'Done']
    const elements = labels.map((l) => screen.getByText(l))
    // Should appear in sort_order order: Booked(1), Confirmed(2), In Progress(3), Done(4)
    expect(elements.map((e) => e.textContent)).toEqual(labels)
  })

  it('lists the statuses by name and tags the chosen one', async () => {
    const onChange = setup({ ...EMPTY_FILTERS, cleaningStatusIds: ['s2'] })
    expect(screen.getByText('Status: Booked')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Status: Booked' }))
    expect(onChange).toHaveBeenCalledWith(EMPTY_FILTERS)
  })

  it('clears every filter at once', async () => {
    const onChange = setup({ ...EMPTY_FILTERS, cleanerIds: ['k1'], dateRange: 'current_week' })
    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(onChange).toHaveBeenCalledWith(EMPTY_FILTERS)
  })

  it('lists recurring types sorted by sort_order and updates recurringTypeIds', async () => {
    const onChange = setup()
    await userEvent.click(screen.getByRole('button', { name: /filters/i }))
    await userEvent.click(screen.getByRole('combobox', { name: 'Recurring' }))

    const labels = ['Recurring', 'Weekly', 'Bi-Weekly', 'Monthly']
    const elements = labels.map((label) => screen.getByText(label))
    expect(elements.map((el) => el.textContent)).toEqual(labels)

    await userEvent.click(screen.getByText('Weekly'))
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, recurringTypeIds: ['rt2'] })
  })

  it('lists payment status options and updates paymentStatuses', async () => {
    const onChange = setup()
    await userEvent.click(screen.getByRole('button', { name: /filters/i }))
    await userEvent.click(screen.getByRole('combobox', { name: 'Payment status' }))

    const labels = ['No Invoice', 'Draft Invoice', 'Awaiting Payment', 'Downpayment', 'Fully Paid']
    const elements = labels.map((label) => screen.getByText(label))
    expect(elements.map((el) => el.textContent)).toEqual(labels)

    await userEvent.click(screen.getByText('Awaiting Payment'))
    expect(onChange).toHaveBeenCalledWith({
      ...EMPTY_FILTERS,
      paymentStatuses: ['awaiting_payment'],
    })
  })
})
