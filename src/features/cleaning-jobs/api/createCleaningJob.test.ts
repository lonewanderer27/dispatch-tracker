import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { createCleaningJob } from '@/features/cleaning-jobs/api/createCleaningJob'
import { JobSaveError } from '@/features/cleaning-jobs/utils/jobSaveError'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'

const createPayload: CreateCleaningJobPayload = {
  schedule: '2026-12-01T16:00:00.000Z',
  company_id: 'co1',
  cleaning_type_ids: ['ct1'],
  hours: 3,
  total_rate: 150,
  notes: null,
  pets: null,
  cleaner_ids: [],
  client: { id: 'cl1' },
  contact: { id: 'k1' },
  property: { id: 'p1' },
}

describe('createCleaningJob', () => {
  it('calls create_cleaning_job once with the payload and returns the new id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'job-1', error: null }) }
    const id = await createCleaningJob(client as unknown as AppSupabaseClient, createPayload)
    expect(id).toBe('job-1')
    expect(client.rpc).toHaveBeenCalledTimes(1)
    expect(client.rpc).toHaveBeenCalledWith('create_cleaning_job', { p_payload: createPayload })
  })

  it('throws the database error message', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Choose at least one cleaning type', code: '22023' },
      }),
    }
    await expect(
      createCleaningJob(client as unknown as AppSupabaseClient, createPayload),
    ).rejects.toThrow('Choose at least one cleaning type')
  })

  it('keeps the database error code for the message shown to the user', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Choose at least one cleaning type', code: '22023' },
      }),
    }
    const error = await createCleaningJob(
      client as unknown as AppSupabaseClient,
      createPayload,
    ).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(JobSaveError)
    expect((error as JobSaveError).code).toBe('22023')
  })
})
