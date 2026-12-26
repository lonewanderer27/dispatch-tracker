import { describe, expect, it, vi } from 'vitest'
import { fetchCleaningJobUpdates } from '@/shared/status-stepper/fetchCleaningJobUpdates'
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

describe('fetchCleaningJobUpdates', () => {
  it('returns an empty list without querying when no job ids are provided', async () => {
    const from = vi.fn()
    const client = { from } as unknown as AppSupabaseClient
    await expect(fetchCleaningJobUpdates(client, ['', '  '])).resolves.toEqual([])
    expect(from).not.toHaveBeenCalled()
  })

  it('deduplicates job ids and orders chronologically', async () => {
    const rows = [
      {
        id: 'u1',
        cleaning_job_id: 'j1',
        old_status_id: null,
        new_status_id: '10000000-0000-0000-0000-000000000001',
        changed_by: 'p1',
        created_at: '2026-12-01T10:00:00+00:00',
      },
    ]
    const { client, from, select, inFn, firstOrder, secondOrder } = clientReturning({
      data: rows,
      error: null,
    })

    await expect(fetchCleaningJobUpdates(client, ['j1', 'j2', 'j1'])).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('cleaning_job_updates')
    expect(select).toHaveBeenCalledWith(
      'id, cleaning_job_id, old_status_id, new_status_id, changed_by, created_at',
    )
    expect(inFn).toHaveBeenCalledWith('cleaning_job_id', ['j1', 'j2'])
    expect(firstOrder).toHaveBeenCalledWith('created_at', { ascending: true })
    expect(secondOrder).toHaveBeenCalledWith('id', { ascending: true })
  })

  it('throws the database error message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchCleaningJobUpdates(client, ['j1'])).rejects.toThrow('permission denied')
  })
})
