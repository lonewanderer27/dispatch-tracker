import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRenderedInvoice } from '@/features/invoices/hooks/useRenderedInvoice'

const renderInvoice = vi.fn()

vi.mock('@/features/invoices/api/renderInvoice', () => ({
  renderInvoice: (...args: unknown[]) => renderInvoice(...args) as unknown,
}))
// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useRenderedInvoice', () => {
  it('renders the invoice for the body', async () => {
    renderInvoice.mockResolvedValue('<p>invoice</p>')
    const { result } = renderHook(() => useRenderedInvoice({ invoice_id: 'i1' }), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toBe('<p>invoice</p>')
    })
    expect(renderInvoice).toHaveBeenCalledWith({}, { invoice_id: 'i1' })
  })

  it('asks nothing while there is no body', () => {
    const { result } = renderHook(() => useRenderedInvoice(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(renderInvoice).not.toHaveBeenCalled()
  })

  it('gives the error at once, without retrying', async () => {
    renderInvoice.mockRejectedValue(new Error('No GST rate'))
    const { result } = renderHook(() => useRenderedInvoice({ invoice_id: 'i1' }), { wrapper })
    await waitFor(() => {
      expect(result.current.error?.message).toBe('No GST rate')
    })
    expect(renderInvoice).toHaveBeenCalledTimes(1)
  })
})
