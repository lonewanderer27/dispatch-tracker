import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useInvoiceJobOptions } from '@/features/invoices/hooks/useInvoiceJobOptions'

const fetchInvoiceJobOptions = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/invoices/api/fetchInvoiceJobOptions', () => ({
  fetchInvoiceJobOptions: (...args: unknown[]) => fetchInvoiceJobOptions(...args) as unknown,
}))

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useInvoiceJobOptions', () => {
  it('loads options for the current bill-to target', async () => {
    fetchInvoiceJobOptions.mockResolvedValue([])
    const { result } = renderHook(() => useInvoiceJobOptions('client', 'c1', undefined, ['j1']), {
      wrapper,
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchInvoiceJobOptions).toHaveBeenCalledWith(
      {},
      { billToKind: 'client', clientId: 'c1', billToCompanyId: undefined, selectedIds: ['j1'] },
    )
  })
})
