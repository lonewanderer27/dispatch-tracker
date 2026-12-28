import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useClient } from '@/features/clients/hooks/useClient'

const fetchClient = vi.fn()

vi.mock('@/features/clients/api/fetchClient', () => ({
  fetchClient: (...args: unknown[]) => fetchClient(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('useClient', () => {
  it('loads the client when an id is given', async () => {
    const client = { id: 'c1', name: 'Xavier Ashby' }
    fetchClient.mockResolvedValue(client)
    const { result } = renderHook(() => useClient('c1'), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchClient).toHaveBeenCalledWith({}, 'c1')
    expect(result.current.data).toEqual(client)
  })

  it('does not fetch when id is undefined', () => {
    const { result } = renderHook(() => useClient(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchClient).not.toHaveBeenCalled()
  })
})
