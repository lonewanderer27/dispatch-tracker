import { describe, expect, it, vi } from 'vitest'
import { fetchDoneJobsForClient } from '@/features/clients/api/fetchDoneJobsForClient'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchDoneJobsForClient', () => {
  it('queries Done jobs for the client and maps them for invoice prefill', async () => {
    const rows = [
      {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
        total_rate: 140,
        hours: 4,
        description: '4 hr regular clean',
        client_id: 'c1',
        clients: { name: 'Xavier Ashby' },
        properties: {
          address_line_1: '1 Main St',
          address_line_2: null,
          city: 'Edmonton',
          province_state: 'AB',
          postal_code: 'T5J 0A1',
          country_code: 'CA',
        },
        cleaning_job_cleaning_types: [{ cleaning_types: { name: 'Regular' } }],
        cleaning_jobs_hour_durations: [
          { id: 'd1', new_hours: 5.5, created_at: '2026-12-01T12:00:00Z' },
        ],
      },
    ]
    const order = vi.fn().mockResolvedValue({ data: rows, error: null })
    const eqStatus = vi.fn(() => ({ order }))
    const eqClient = vi.fn(() => ({ eq: eqStatus }))
    const select = vi.fn(() => ({ eq: eqClient }))
    const from = vi.fn(() => ({ select }))

    const result = await fetchDoneJobsForClient(
      { from } as unknown as AppSupabaseClient,
      'c1',
      'co1',
    )

    expect(from).toHaveBeenCalledWith('cleaning_jobs')
    expect(eqClient).toHaveBeenCalledWith('client_id', 'c1')
    expect(eqStatus).toHaveBeenCalledWith(
      'cleaning_status_id',
      '10000000-0000-0000-0000-000000000004',
    )
    expect(result).toEqual([
      {
        id: 'j1',
        company_id: 'co1',
        client_id: 'c1',
        client_name: 'Xavier Ashby',
        address: '1 Main St, Edmonton, AB T5J 0A1, CA',
        description: '4 hr regular clean',
        total_rate: 140,
        effective_hours: 5.5,
        schedule: '2026-12-01T09:00:00+00:00',
        cleaning_types: [{ name: 'Regular' }],
      },
    ])
  })
})
