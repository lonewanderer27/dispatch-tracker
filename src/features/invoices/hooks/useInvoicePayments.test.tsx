import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useInvoicePayments } from '@/features/invoices/hooks/useInvoicePayments'

const { fetchInvoicePayments } = vi.hoisted(() => ({
  fetchInvoicePayments: vi.fn(),
}))

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/invoices/api/fetchInvoicePayments', () => ({ fetchInvoicePayments }))

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {children}
    </QueryClientProvider>
  )
}

describe('useInvoicePayments', () => {
  it('fetches payments when an invoiceId is given', async () => {
    const rows = [{ id: 'p1', invoice_id: 'i1', amount: 100 }]
    fetchInvoicePayments.mockResolvedValue(rows)
    const { result } = renderHook(() => useInvoicePayments('i1'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual(rows)
    })
    expect(fetchInvoicePayments).toHaveBeenCalledWith({}, 'i1')
  })

  it('skips fetching when invoiceId is undefined', () => {
    fetchInvoicePayments.mockReset()
    const { result } = renderHook(() => useInvoicePayments(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchInvoicePayments).not.toHaveBeenCalled()
  })
})
