import { describe, expect, it, vi } from 'vitest'
import { fetchInvoicesUpdates } from '@/shared/status-stepper/fetchInvoicesUpdates'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const secondOrder = vi.fn(() => Promise.resolve(result))
  const firstOrder = vi.fn(() => ({ order: secondOrder }))
  const inFn = vi.fn(() => ({ order: firstOrder }))
  const select = vi.fn(() => ({ in: inFn }))
  const from = vi.fn(() => ({ select }))
  return {
    client: { from } as unknown as AppSupabaseClient,
    from,
    select,
    inFn,
    firstOrder,
    secondOrder,
  }
}

describe('fetchInvoicesUpdates', () => {
  it('returns an empty list without querying when no invoice ids are provided', async () => {
    const from = vi.fn()
    const client = { from } as unknown as AppSupabaseClient
    await expect(fetchInvoicesUpdates(client, ['', '  '])).resolves.toEqual([])
    expect(from).not.toHaveBeenCalled()
  })

  it('deduplicates invoice ids and orders chronologically', async () => {
    const rows = [
      {
        id: 'iu1',
        invoice_id: 'i1',
        old_status_id: '20000000-0000-0000-0000-000000000001',
        new_status_id: '20000000-0000-0000-0000-000000000002',
        changed_by: 'p1',
        created_at: '2026-12-02T10:00:00+00:00',
      },
    ]
    const { client, from, select, inFn, firstOrder, secondOrder } = clientReturning({
      data: rows,
      error: null,
    })

    await expect(fetchInvoicesUpdates(client, ['i1', 'i2', 'i1'])).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('invoices_updates')
    expect(select).toHaveBeenCalledWith(
      'id, invoice_id, old_status_id, new_status_id, changed_by, created_at',
    )
    expect(inFn).toHaveBeenCalledWith('invoice_id', ['i1', 'i2'])
    expect(firstOrder).toHaveBeenCalledWith('created_at', { ascending: true })
    expect(secondOrder).toHaveBeenCalledWith('id', { ascending: true })
  })

  it('throws the database error message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchInvoicesUpdates(client, ['i1'])).rejects.toThrow('permission denied')
  })
})
