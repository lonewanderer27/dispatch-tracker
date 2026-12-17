import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchIssuerTemplates } from '@/features/invoices/api/fetchIssuerTemplates'

/** A stand-in for `from(...).select(...).eq(...).eq(...).order(...)` that records each call. */
function clientReturning(result: { data: unknown; error: unknown }) {
  const calls: unknown[][] = []
  interface Chain {
    select: (...args: unknown[]) => Chain
    eq: (...args: unknown[]) => Chain
    order: (...args: unknown[]) => Promise<unknown>
  }
  const chain: Chain = {
    select: (...args) => {
      calls.push(['select', ...args])
      return chain
    },
    eq: (...args) => {
      calls.push(['eq', ...args])
      return chain
    },
    order: (...args) => {
      calls.push(['order', ...args])
      return Promise.resolve(result)
    },
  }
  const from = vi.fn(() => chain)
  return { client: { from } as unknown as AppSupabaseClient, from, calls }
}

describe('fetchIssuerTemplates', () => {
  it("asks for the company's approved templates, newest version first", async () => {
    const { client, from, calls } = clientReturning({ data: [], error: null })
    await fetchIssuerTemplates(client, 'co1')
    expect(from).toHaveBeenCalledWith('invoice_templates')
    expect(calls).toEqual([
      ['select', 'id, variant, version'],
      ['eq', 'company_id', 'co1'],
      ['eq', 'draft', false],
      ['order', 'version', { ascending: false }],
    ])
  })

  it('keeps the highest version of each style, in style order', async () => {
    const { client } = clientReturning({
      data: [
        { id: 't5', variant: 'modern', version: 3 },
        { id: 't4', variant: 'classic', version: 2 },
        { id: 't3', variant: 'modern', version: 2 },
        { id: 't1', variant: 'classic', version: 1 },
      ],
      error: null,
    })
    await expect(fetchIssuerTemplates(client, 'co1')).resolves.toEqual([
      { id: 't4', variant: 'classic', version: 2 },
      { id: 't5', variant: 'modern', version: 3 },
    ])
  })

  it('throws the database message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchIssuerTemplates(client, 'co1')).rejects.toThrow('permission denied')
  })
})
