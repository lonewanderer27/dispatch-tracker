import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCleaningJobUpdates } from '@/shared/status-stepper/useCleaningJobUpdates'

const fetchUpdatesMock = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/status-stepper/fetchCleaningJobUpdates', () => ({
  fetchCleaningJobUpdates: (...args: unknown[]) => fetchUpdatesMock(...args) as unknown,
}))

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useCleaningJobUpdates', () => {
  beforeEach(() => {
    fetchUpdatesMock.mockReset()
  })

  it('does not fetch when job ids are empty or disabled', () => {
    const empty = renderHook(() => useCleaningJobUpdates([]), { wrapper })
    expect(empty.result.current.fetchStatus).toBe('idle')

    const disabled = renderHook(() => useCleaningJobUpdates(['j1'], { enabled: false }), {
      wrapper,
    })
    expect(disabled.result.current.fetchStatus).toBe('idle')
    expect(fetchUpdatesMock).not.toHaveBeenCalled()
  })

  it('fetches deduplicated sorted job ids', async () => {
    const rows = [
      {
        id: 'u1',
        cleaning_job_id: 'j1',
        old_status_id: null,
        new_status_id: '10000000-0000-0000-0000-000000000001',
        changed_by: null,
        created_at: '2026-12-01T09:00:00Z',
      },
    ]
    fetchUpdatesMock.mockResolvedValue(rows)

    const { result } = renderHook(() => useCleaningJobUpdates(['j2', 'j1', 'j2']), {
      wrapper,
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchUpdatesMock).toHaveBeenCalledWith(expect.anything(), ['j1', 'j2'])
    expect(result.current.data).toEqual(rows)
  })
})
