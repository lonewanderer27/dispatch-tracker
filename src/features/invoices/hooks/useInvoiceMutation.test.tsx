import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { act } from 'react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import { RpcError } from '@/features/invoices/utils/rpcError'

// The hook passes the shared client to the call; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: { stub: true } }))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { wrapper, invalidate }
}

describe('useInvoiceMutation', () => {
  it('runs the call with the shared client and reloads every invoice query', async () => {
    const run = vi.fn().mockResolvedValue(undefined)
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useInvoiceMutation<{ id: string }>(run), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ id: 'i1' })
    })
    expect(run).toHaveBeenCalledWith({ stub: true }, { id: 'i1' })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['invoices'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
  })

  it('reloads on a conflict, so the screen shows the invoice as it is now', async () => {
    const run = vi.fn().mockRejectedValue(new RpcError('stale', '40001'))
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useInvoiceMutation(run), { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync({})).rejects.toThrow('stale')
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['invoices'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
  })

  it('does not reload on another refusal', async () => {
    const run = vi.fn().mockRejectedValue(new RpcError('no permission', '42501'))
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useInvoiceMutation(run), { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync({})).rejects.toThrow('no permission')
    })
    expect(invalidate).not.toHaveBeenCalled()
  })
})
