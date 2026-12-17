import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useInvoice } from '@/features/invoices/hooks/useInvoice'

const fetchInvoice = vi.fn()

vi.mock('@/features/invoices/api/fetchInvoice', () => ({
  fetchInvoice: (...args: unknown[]) => fetchInvoice(...args) as unknown,
}))
// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useInvoice', () => {
  it('loads the invoice', async () => {
    fetchInvoice.mockResolvedValue({ id: 'i1' })
    const { result } = renderHook(() => useInvoice('i1'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual({ id: 'i1' })
    })
    expect(fetchInvoice).toHaveBeenCalledWith({}, 'i1')
  })

  it('asks nothing without an id', () => {
    const { result } = renderHook(() => useInvoice(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchInvoice).not.toHaveBeenCalled()
  })
})
