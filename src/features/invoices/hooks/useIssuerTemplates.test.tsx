import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useIssuerTemplates } from '@/features/invoices/hooks/useIssuerTemplates'

const fetchIssuerTemplates = vi.fn()

vi.mock('@/features/invoices/api/fetchIssuerTemplates', () => ({
  fetchIssuerTemplates: (...args: unknown[]) => fetchIssuerTemplates(...args) as unknown,
}))
// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useIssuerTemplates', () => {
  it("loads the company's styles for the issuer and optional billed company", async () => {
    const templates = [{ id: 't1', variant: 'classic', version: 1, company_billed_to_id: 'co2' }]
    fetchIssuerTemplates.mockResolvedValue(templates)
    const { result } = renderHook(() => useIssuerTemplates('co1', 'co2'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual(templates)
    })
    expect(fetchIssuerTemplates).toHaveBeenCalledWith({}, 'co1', 'co2')
  })

  it('asks nothing until a company is chosen', () => {
    const { result } = renderHook(() => useIssuerTemplates(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchIssuerTemplates).not.toHaveBeenCalled()
  })
})
