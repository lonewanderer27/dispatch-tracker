import { describe, expect, it, vi } from 'vitest'
import { fetchPostDoneJobContext } from '@/shared/post-done-checks/fetchPostDoneJobContext'
import type { AppSupabaseClient } from '@/shared/supabase'

function mockClient(
  jobResult: { data: unknown; error: { message: string } | null },
  addressResult: { data: string | null; error: { message: string } | null } = {
    data: '12 Maple Ridge',
    error: null,
  },
) {
  const maybeSingle = vi.fn().mockResolvedValue(jobResult)
  const eq = vi.fn().mockReturnValue({ maybeSingle })
  const select = vi.fn().mockReturnValue({ eq })
  const from = vi.fn().mockReturnValue({ select })
  const rpc = vi.fn().mockResolvedValue(addressResult)
  return { client: { from, rpc } as unknown as AppSupabaseClient, from, eq, rpc }
}

describe('fetchPostDoneJobContext', () => {
  it('loads job invoice prefill fields, complete address, and normalized recurring metadata', async () => {
    const { client, from, eq, rpc } = mockClient({
      data: {
        id: 'j1',
        schedule: '2026-01-10T09:00:00Z',
        total_rate: 150,
        hours: 3,
        description: 'Deep clean',
        client_id: 'c1',
        property_id: 'p1',
        clients: { name: 'Ada Lovelace', company_id: 'co1' },
        cleaning_job_cleaning_types: [
          { cleaning_types: { name: 'Deep' } },
          { cleaning_types: null },
        ],
        cleaning_jobs_hour_durations: [
          { id: 'd1', new_hours: 4.5, created_at: '2026-01-10T11:00:00Z' },
        ],
        recurring_cleaning_jobs: [
          {
            id: 'r1',
            cleaning_job_id: 'j1',
            recurring_type_id: 'rt-w',
            effective_period: '[2026-01-01,2026-03-31]',
            next_cleaning_job_id: null,
            recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
          },
        ],
      },
      error: null,
    })

    const result = await fetchPostDoneJobContext(client, 'j1')

    expect(from).toHaveBeenCalledWith('cleaning_jobs')
    expect(eq).toHaveBeenCalledWith('id', 'j1')
    expect(rpc).toHaveBeenCalledWith('get_complete_address_for_property_id', {
      p_property_id: 'p1',
    })
    expect(result).toEqual({
      id: 'j1',
      company_id: 'co1',
      client_id: 'c1',
      client_name: 'Ada Lovelace',
      address: '12 Maple Ridge',
      description: 'Deep clean',
      total_rate: 150,
      effective_hours: 4.5,
      schedule: '2026-01-10T09:00:00Z',
      cleaning_types: [{ name: 'Deep' }],
      recurring: {
        id: 'r1',
        cleaning_job_id: 'j1',
        recurring_type_id: 'rt-w',
        effective_period: '[2026-01-01,2026-03-31]',
        next_cleaning_job_id: null,
        recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
        cleaning_jobs: {
          id: 'j1',
          schedule: '2026-01-10T09:00:00Z',
          clients: { name: 'Ada Lovelace' },
        },
      },
    })
  })

  it('throws when the job is missing or either request errors', async () => {
    const missing = mockClient({ data: null, error: null })
    await expect(fetchPostDoneJobContext(missing.client, 'j1')).rejects.toThrow(
      'Cleaning job not found',
    )

    const jobErr = mockClient({ data: null, error: { message: 'db down' } })
    await expect(fetchPostDoneJobContext(jobErr.client, 'j1')).rejects.toThrow('db down')

    const addrErr = mockClient(
      {
        data: {
          id: 'j1',
          schedule: '2026-01-10T09:00:00Z',
          total_rate: 100,
          description: null,
          client_id: 'c1',
          property_id: 'p1',
          clients: null,
          cleaning_job_cleaning_types: [],
          recurring_cleaning_jobs: null,
        },
        error: null,
      },
      { data: null, error: { message: 'address rpc failed' } },
    )
    await expect(fetchPostDoneJobContext(addrErr.client, 'j1')).rejects.toThrow(
      'address rpc failed',
    )
  })
})
