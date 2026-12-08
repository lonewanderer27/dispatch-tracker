import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { useInvoiceUrlQuery } from '@/features/invoices/hooks/useInvoiceUrlQuery'
import { DEFAULT_INVOICE_QUERY } from '@/features/invoices/utils/invoiceQuery'

function wrapperAt(url: string) {
  return ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  )
}

describe('useInvoiceUrlQuery', () => {
  it('reads the query from the URL', () => {
    const { result } = renderHook(() => useInvoiceUrlQuery(), {
      wrapper: wrapperAt('/invoices?q=tidy&void=1&page=2'),
    })
    expect(result.current[0]).toEqual({
      ...DEFAULT_INVOICE_QUERY,
      search: 'tidy',
      showVoid: true,
      page: 2,
    })
  })

  it('writes a new query to the URL', () => {
    const { result } = renderHook(() => [useInvoiceUrlQuery(), useLocation()] as const, {
      wrapper: wrapperAt('/invoices'),
    })
    act(() => {
      result.current[0][1]({ ...DEFAULT_INVOICE_QUERY, sortBy: 'number', sortDir: 'asc' })
    })
    expect(result.current[1].search).toBe('?sort=number&dir=asc')
  })
})
