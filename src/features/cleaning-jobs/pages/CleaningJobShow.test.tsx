import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobShow } from '@/features/cleaning-jobs/pages/CleaningJobShow'

const useOneMock = vi.fn()

vi.mock('@refinedev/antd', () => ({
  Show: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => null,
}))
vi.mock('@refinedev/core', () => ({
  useOne: (...args: unknown[]) => useOneMock(...args) as unknown,
  useCan: () => ({ data: { can: false } }),
}))
vi.mock('@/features/cleaning-jobs/components/FeedbackModal', () => ({ FeedbackModal: () => null }))
vi.mock('@/features/cleaning-jobs/hooks/useCompleteAddress', () => ({
  useCompleteAddress: () => ({ data: '12 Maple Ridge Crescent, Edmonton, AB' }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useClientFeedbacks', () => ({
  useClientFeedbacks: () => ({
    data: [{ id: 'f1', rating: 4, feedback: null, created_at: '2026-12-05T10:00:00+00:00' }],
    isLoading: false,
    error: null,
  }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))

const LONG_NOTES = 'n'.repeat(300)

function showJob() {
  return {
    id: 'j1',
    schedule: '2026-12-01T09:00:00+00:00',
    rate: 75.5,
    est_hours: 3,
    pets: 'Two dogs in the garden',
    description: LONG_NOTES,
    property_id: 'p1',
    contact_id: 'ct1',
    clients: { name: 'Xavier Ashby', company_id: 'co1', companies: { name: 'The Tidy Team' } },
    contacts: {
      first_name: 'Ada',
      last_name: 'Lovelace',
      contact_no: '555-0100',
      messenger_link: 'https://m.me/ada',
      whatsapp: '+61 400 000 000',
    },
    cleaning_statuses: { name: 'Booked', color_motif: 'blue' },
    cleaning_job_cleaning_types: [{ cleaning_types: { name: 'Deep', color_motif: 'purple' } }],
    cleaning_job_assignments: [
      {
        cleaner_id: 'k1',
        cleaners: { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
      },
    ],
  }
}

/** The value cell of a Descriptions row, found from its label (the label and value are in one row). */
function valueOf(label: string): HTMLElement {
  const row = screen.getByText(label).closest('tr')
  const cell = row?.querySelector('td')
  if (!cell) throw new Error(`no value cell for ${label}`)
  return cell
}

function renderShow() {
  return render(
    <MemoryRouter initialEntries={['/cleaning-jobs/show/j1']}>
      <Routes>
        <Route path="/cleaning-jobs/show/:id" element={<CleaningJobShow />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useOneMock.mockReturnValue({
    result: showJob(),
    query: { isLoading: false },
  })
})

describe('CleaningJobShow', () => {
  it('shows the client, the status and the rate in CAD', () => {
    renderShow()
    expect(screen.getByText('Xavier Ashby')).toBeInTheDocument()
    expect(screen.getByText('Booked')).toBeInTheDocument()
    expect(screen.getByText('$75.50')).toBeInTheDocument()
  })

  it('shows the full notes of a long note', () => {
    renderShow()
    expect(screen.getByText(LONG_NOTES)).toBeInTheDocument()
  })

  it('shows the pets text', () => {
    renderShow()
    expect(screen.getByText('Two dogs in the garden')).toBeInTheDocument()
  })

  it('shows the contact with its Messenger link and WhatsApp number', () => {
    renderShow()
    expect(screen.getByText('Ada Lovelace (555-0100)')).toBeInTheDocument()
    expect(screen.getByText('https://m.me/ada')).toBeInTheDocument()
    expect(screen.getByText('+61 400 000 000')).toBeInTheDocument()
  })

  it('shows a contact with no last name, number, Messenger link or WhatsApp number without "null"', () => {
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        contacts: {
          first_name: 'Ada',
          last_name: null,
          contact_no: null,
          messenger_link: null,
          whatsapp: null,
        },
      },
      query: { isLoading: false },
    })
    renderShow()
    expect(screen.getByText('Ada')).toBeInTheDocument()
    expect(screen.queryByText(/null|undefined/)).not.toBeInTheDocument()
    expect(valueOf('Messenger')).toHaveTextContent('-')
    expect(valueOf('WhatsApp')).toHaveTextContent('-')
  })

  it('groups the property address and pets under Job details, after the Client group', () => {
    renderShow()
    const client = screen.getByRole('heading', { name: 'Client' })
    const details = screen.getByRole('heading', { name: 'Job details' })
    const follows = (before: Node, after: Node) =>
      Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(client, screen.getByText('Messenger'))).toBe(true)
    expect(follows(screen.getByText('WhatsApp'), details)).toBe(true)
    expect(follows(details, screen.getByText('Property address'))).toBe(true)
    expect(follows(details, screen.getByText('Pets'))).toBe(true)
  })

  it('shows "No comment" for a feedback with no text', () => {
    renderShow()
    expect(screen.getByText('No comment')).toBeInTheDocument()
  })
})
