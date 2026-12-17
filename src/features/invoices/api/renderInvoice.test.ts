import { FunctionsHttpError } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { renderInvoice } from '@/features/invoices/api/renderInvoice'

function clientReturning(result: { data: unknown; error: unknown }) {
  const invoke = vi.fn().mockResolvedValue(result)
  return { client: { functions: { invoke } } as unknown as AppSupabaseClient, invoke }
}

describe('renderInvoice', () => {
  it('sends the body to render-invoice and returns the HTML', async () => {
    const { client, invoke } = clientReturning({ data: { html: '<p>ok</p>' }, error: null })
    await expect(renderInvoice(client, { invoice_id: 'i1' })).resolves.toBe('<p>ok</p>')
    expect(invoke).toHaveBeenCalledWith('render-invoice', { body: { invoice_id: 'i1' } })
  })

  it("throws the function's own message on a refusal", async () => {
    const response = new Response(
      JSON.stringify({ error: 'The issuing company has no GST rate set' }),
      {
        status: 422,
      },
    )
    const { client } = clientReturning({ data: null, error: new FunctionsHttpError(response) })
    await expect(renderInvoice(client, { invoice_id: 'i1' })).rejects.toThrow(
      'The issuing company has no GST rate set',
    )
  })

  it('throws the error message when the function sent no message', async () => {
    const { client } = clientReturning({ data: null, error: new Error('Failed to fetch') })
    await expect(renderInvoice(client, { invoice_id: 'i1' })).rejects.toThrow('Failed to fetch')
  })

  it('throws when the answer has no HTML', async () => {
    const { client } = clientReturning({ data: {}, error: null })
    await expect(renderInvoice(client, { invoice_id: 'i1' })).rejects.toThrow(
      'The invoice could not be rendered',
    )
  })
})
