import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { InvoiceJobLinks } from '@/features/invoices/components/InvoiceJobLinks'
import type { InvoiceListJob } from '@/features/invoices/utils/invoiceJobLabel'

function job(day: number, clientName = 'Ellen Park'): InvoiceListJob {
  return {
    id: `j${String(day)}`,
    schedule: `2026-12-0${String(day)}T09:00:00+00:00`,
    client_name: clientName,
  }
}

function renderLinks(jobs: InvoiceListJob[], showClient = false) {
  return render(
    <MemoryRouter>
      <InvoiceJobLinks invoiceId="i1" jobs={jobs} showClient={showClient} timeZone="UTC" />
    </MemoryRouter>,
  )
}

describe('InvoiceJobLinks', () => {
  it('shows a dash when the invoice covers no cleaning job', () => {
    renderLinks([])
    expect(screen.getByText('-')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('links each job to its view page, labelled with its day', () => {
    renderLinks([job(1), job(2)])
    expect(screen.getByRole('link', { name: 'Dec 1, 2026' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j1',
    )
    expect(screen.getByRole('link', { name: 'Dec 2, 2026' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j2',
    )
  })

  it('names the client when asked (a company is billed)', () => {
    renderLinks([job(1, 'Parker Thornbury')], true)
    expect(screen.getByRole('link', { name: 'Dec 1, 2026 — Parker Thornbury' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j1',
    )
  })

  it('shows three jobs and links the rest to the invoice', () => {
    renderLinks([job(1), job(2), job(3), job(4)])
    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.queryByRole('link', { name: 'Dec 4, 2026' })).toBeNull()
    expect(screen.getByRole('link', { name: '+1 more' })).toHaveAttribute(
      'href',
      '/invoices/show/i1',
    )
  })
})
