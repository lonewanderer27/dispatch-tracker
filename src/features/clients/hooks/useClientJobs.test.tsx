import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useClientJobs } from '@/features/clients/hooks/useClientJobs'

const fetchClientJobs = vi.fn()

vi.mock('@/features/clients/api/fetchClientJobs', () => ({
  fetchClientJobs: (...args: unknown[]) => fetchClientJobs(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('useClientJobs', () => {
  it('loads the jobs when an id is given', async () => {
    const jobs = [{ id: 'j1' }]
    fetchClientJobs.mockResolvedValue(jobs)
    const { result } = renderHook(() => useClientJobs('c1'), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchClientJobs).toHaveBeenCalledWith({}, 'c1')
    expect(result.current.data).toEqual(jobs)
  })

  it('does not fetch when id is undefined', () => {
    const { result } = renderHook(() => useClientJobs(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchClientJobs).not.toHaveBeenCalled()
  })
})
