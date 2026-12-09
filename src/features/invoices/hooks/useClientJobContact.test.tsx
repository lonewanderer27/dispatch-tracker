import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useClientJobContact } from '@/features/invoices/hooks/useClientJobContact'

const fetchClientJobContact = vi.fn()

vi.mock('@/features/invoices/api/fetchClientJobContact', () => ({
  fetchClientJobContact: (...args: unknown[]) => fetchClientJobContact(...args) as unknown,
}))
// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useClientJobContact', () => {
  it("loads the client's latest job contact", async () => {
    fetchClientJobContact.mockResolvedValue({ contactNo: '403-555-0111', address: null })
    const { result } = renderHook(() => useClientJobContact('c1'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual({ contactNo: '403-555-0111', address: null })
    })
    expect(fetchClientJobContact).toHaveBeenCalledWith({}, 'c1')
  })

  it('asks nothing until a client is chosen', () => {
    const { result } = renderHook(() => useClientJobContact(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchClientJobContact).not.toHaveBeenCalled()
  })
})
