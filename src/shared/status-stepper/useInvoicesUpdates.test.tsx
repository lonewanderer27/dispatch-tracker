import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useInvoicesUpdates } from '@/shared/status-stepper/useInvoicesUpdates'

const fetchUpdatesMock = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/status-stepper/fetchInvoicesUpdates', () => ({
  fetchInvoicesUpdates: (...args: unknown[]) => fetchUpdatesMock(...args) as unknown,
}))

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useInvoicesUpdates', () => {
  beforeEach(() => {
    fetchUpdatesMock.mockReset()
  })

  it('does not fetch when invoice ids are empty or disabled', () => {
    const empty = renderHook(() => useInvoicesUpdates([]), { wrapper })
    expect(empty.result.current.fetchStatus).toBe('idle')

    const disabled = renderHook(() => useInvoicesUpdates(['i1'], { enabled: false }), {
      wrapper,
    })
    expect(disabled.result.current.fetchStatus).toBe('idle')
    expect(fetchUpdatesMock).not.toHaveBeenCalled()
  })

  it('fetches deduplicated sorted invoice ids', async () => {
    const rows = [
      {
        id: 'iu1',
        invoice_id: 'i1',
        old_status_id: '20000000-0000-0000-0000-000000000001',
        new_status_id: '20000000-0000-0000-0000-000000000002',
        changed_by: null,
        created_at: '2026-12-01T09:00:00Z',
      },
    ]
    fetchUpdatesMock.mockResolvedValue(rows)

    const { result } = renderHook(() => useInvoicesUpdates(['i2', 'i1', 'i2']), {
      wrapper,
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchUpdatesMock).toHaveBeenCalledWith(expect.anything(), ['i1', 'i2'])
    expect(result.current.data).toEqual(rows)
  })
})
