import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BillToKind } from '@/features/invoices/components/BillToKind'

describe('BillToKind', () => {
  it('says Client for a client', () => {
    render(<BillToKind kind="client" />)
    expect(screen.getByText('Client')).toBeInTheDocument()
  })

  it('says Company for a company', () => {
    render(<BillToKind kind="company" />)
    expect(screen.getByText('Company')).toBeInTheDocument()
  })
})
