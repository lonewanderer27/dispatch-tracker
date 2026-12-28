import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useClientInvoices } from '@/features/clients/hooks/useClientInvoices'

const fetchClientInvoices = vi.fn()

vi.mock('@/features/clients/api/fetchClientInvoices', () => ({
  fetchClientInvoices: (...args: unknown[]) => fetchClientInvoices(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('useClientInvoices', () => {
  it('loads the invoices when an id is given', async () => {
    const invoices = [{ id: 'i1' }]
    fetchClientInvoices.mockResolvedValue(invoices)
    const { result } = renderHook(() => useClientInvoices('c1'), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchClientInvoices).toHaveBeenCalledWith({}, 'c1')
    expect(result.current.data).toEqual(invoices)
  })

  it('does not fetch when id is undefined', () => {
    const { result } = renderHook(() => useClientInvoices(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchClientInvoices).not.toHaveBeenCalled()
  })
})
