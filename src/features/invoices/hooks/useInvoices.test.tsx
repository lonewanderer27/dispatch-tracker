import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useInvoices } from '@/features/invoices/hooks/useInvoices'
import { DEFAULT_INVOICE_QUERY } from '@/features/invoices/utils/invoiceQuery'

const fetchInvoices = vi.fn()

vi.mock('@/features/invoices/api/fetchInvoices', () => ({
  fetchInvoices: (...args: unknown[]) => fetchInvoices(...args) as unknown,
}))

// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useInvoices', () => {
  it('loads the page for the query', async () => {
    fetchInvoices.mockResolvedValue({ rows: [], total: 0 })
    const { result } = renderHook(() => useInvoices(DEFAULT_INVOICE_QUERY), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchInvoices).toHaveBeenCalledWith({}, DEFAULT_INVOICE_QUERY)
    expect(result.current.data).toEqual({ rows: [], total: 0 })
  })
})
