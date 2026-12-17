import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useBillingDetails } from '@/features/invoices/hooks/useBillingDetails'

const fetchBillingDetails = vi.fn()

vi.mock('@/features/invoices/api/fetchBillingDetails', () => ({
  fetchBillingDetails: (...args: unknown[]) => fetchBillingDetails(...args) as unknown,
}))
// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useBillingDetails', () => {
  it("loads the company's billing details", async () => {
    fetchBillingDetails.mockResolvedValue({ company_id: 'co1', gst_percent: 5 })
    const { result } = renderHook(() => useBillingDetails('co1'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual({ company_id: 'co1', gst_percent: 5 })
    })
    expect(fetchBillingDetails).toHaveBeenCalledWith({}, 'co1')
  })

  it('asks nothing until a company is chosen', () => {
    const { result } = renderHook(() => useBillingDetails(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchBillingDetails).not.toHaveBeenCalled()
  })
})
