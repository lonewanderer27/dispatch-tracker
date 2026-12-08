import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useClients } from '@/features/clients/hooks/useClients'
import { DEFAULT_CLIENT_QUERY } from '@/features/clients/utils/clientQuery'

const fetchClients = vi.fn()

vi.mock('@/features/clients/api/fetchClients', () => ({
  fetchClients: (...args: unknown[]) => fetchClients(...args) as unknown,
}))

// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useClients', () => {
  it('loads the page for the query', async () => {
    fetchClients.mockResolvedValue({ rows: [], total: 0 })
    const { result } = renderHook(() => useClients(DEFAULT_CLIENT_QUERY), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchClients).toHaveBeenCalledWith({}, DEFAULT_CLIENT_QUERY)
    expect(result.current.data).toEqual({ rows: [], total: 0 })
  })
})
