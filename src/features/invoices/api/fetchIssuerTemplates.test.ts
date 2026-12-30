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
      [
        'select',
        'id, variant, version, company_billed_to_id, default_show_qty, default_show_hours',
      ],
      ['eq', 'company_id', 'co1'],
      ['eq', 'draft', false],
      ['order', 'version', { ascending: false }],
    ])
  })

  it('keeps the highest version of each style, in style order, ignoring billed-to rows when no company is billed', async () => {
    const { client } = clientReturning({
      data: [
        { id: 't6', variant: 'classic', version: 1, company_billed_to_id: 'co-mip' },
        { id: 't5', variant: 'modern', version: 3, company_billed_to_id: null },
        { id: 't4', variant: 'classic', version: 2, company_billed_to_id: null },
        { id: 't3', variant: 'modern', version: 2, company_billed_to_id: null },
        { id: 't1', variant: 'classic', version: 1, company_billed_to_id: null },
      ],
      error: null,
    })
    await expect(fetchIssuerTemplates(client, 'co1')).resolves.toEqual([
      { id: 't4', variant: 'classic', version: 2, company_billed_to_id: null },
      { id: 't5', variant: 'modern', version: 3, company_billed_to_id: null },
    ])
  })

  it('overrides matching variants with templates for the billed company while keeping other styles', async () => {
    const { client } = clientReturning({
      data: [
        { id: 't-mip-v2', variant: 'classic', version: 2, company_billed_to_id: 'co-mip' },
        { id: 't-mip-v1', variant: 'classic', version: 1, company_billed_to_id: 'co-mip' },
        { id: 't-other', variant: 'classic', version: 1, company_billed_to_id: 'co-other' },
        { id: 't-modern', variant: 'modern', version: 1, company_billed_to_id: null },
        { id: 't-classic', variant: 'classic', version: 1, company_billed_to_id: null },
      ],
      error: null,
    })
    await expect(fetchIssuerTemplates(client, 'co1', 'co-mip')).resolves.toEqual([
      { id: 't-mip-v2', variant: 'classic', version: 2, company_billed_to_id: 'co-mip' },
      { id: 't-modern', variant: 'modern', version: 1, company_billed_to_id: null },
    ])
  })

  it('throws the database message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchIssuerTemplates(client, 'co1')).rejects.toThrow('permission denied')
  })
})
