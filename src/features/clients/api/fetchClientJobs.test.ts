import { describe, expect, it, vi } from 'vitest'
import { fetchClientJobs } from '@/features/clients/api/fetchClientJobs'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const order = vi.fn(() => Promise.resolve(result))
  const eq = vi.fn(() => ({ order }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as AppSupabaseClient, from, select, eq, order }
}

describe('fetchClientJobs', () => {
  it('fetches the client cleaning jobs ordered newest first', async () => {
    const rows = [{ id: 'j1', schedule: '2026-12-01T09:00:00+00:00', total_rate: 150 }]
    const { client, from, select, eq, order } = clientReturning({ data: rows, error: null })
    await expect(fetchClientJobs(client, 'c1')).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('cleaning_jobs')
    expect(select).toHaveBeenCalledWith(
      'id, schedule, total_rate, hours, description, property_id, ' +
        'cleaning_statuses(name, color_motif), ' +
        'cleaning_job_cleaning_types(cleaning_types(name, color_motif)), ' +
        'cleaning_job_assignments(cleaners(id, first_name, middle_name, last_name))',
    )
    expect(eq).toHaveBeenCalledWith('client_id', 'c1')
    expect(order).toHaveBeenCalledWith('schedule', { ascending: false })
  })

  it('throws the database message on failure', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'No access' } })
    await expect(fetchClientJobs(client, 'c1')).rejects.toThrow('No access')
  })
})
