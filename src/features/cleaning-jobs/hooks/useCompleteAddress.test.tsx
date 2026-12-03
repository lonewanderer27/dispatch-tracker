import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return wrapper
}

describe('useCompleteAddress', () => {
  it('calls get_complete_address_for_property_id', async () => {
    rpc.mockResolvedValue({ data: '1 Test St', error: null })
    const { result } = renderHook(() => useCompleteAddress('p1'), { wrapper: setup() })
    await waitFor(() => {
      expect(result.current.data).toBe('1 Test St')
    })
    expect(rpc).toHaveBeenCalledWith('get_complete_address_for_property_id', {
      p_property_id: 'p1',
    })
  })

  it('does nothing without a property id', () => {
    renderHook(() => useCompleteAddress(undefined), { wrapper: setup() })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('shares one cached request between two components', async () => {
    rpc.mockResolvedValue({ data: '1 Test St', error: null })
    const wrapper = setup()
    const first = renderHook(() => useCompleteAddress('p1'), { wrapper })
    await waitFor(() => {
      expect(first.result.current.isSuccess).toBe(true)
    })
    const second = renderHook(() => useCompleteAddress('p1'), { wrapper })
    expect(second.result.current.data).toBe('1 Test St')
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
