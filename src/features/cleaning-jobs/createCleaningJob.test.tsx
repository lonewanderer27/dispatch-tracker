import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createCleaningJob } from '@/features/cleaning-jobs/api'
import { CreateJobError } from '@/features/cleaning-jobs/utils/createJobError'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'
import { useCreateCleaningJob } from '@/features/cleaning-jobs/hooks'
import type { AppSupabaseClient } from '@/shared/supabase'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

const payload: CreateCleaningJobPayload = {
  schedule: '2026-12-01T16:00:00.000Z',
  company_id: 'co1',
  cleaning_type_ids: ['ct1'],
  est_hours: 3,
  rate: 150,
  notes: null,
  cleaner_ids: [],
  client: { id: 'cl1' },
  contact: { id: 'k1' },
  property: { id: 'p1' },
}

describe('createCleaningJob', () => {
  it('calls create_cleaning_job once with the payload and returns the new id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'job-1', error: null }) }
    const id = await createCleaningJob(client as unknown as AppSupabaseClient, payload)
    expect(id).toBe('job-1')
    expect(client.rpc).toHaveBeenCalledTimes(1)
    expect(client.rpc).toHaveBeenCalledWith('create_cleaning_job', { p_payload: payload })
  })

  it('throws the database error message', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Choose at least one cleaning type', code: '22023' },
      }),
    }
    await expect(
      createCleaningJob(client as unknown as AppSupabaseClient, payload),
    ).rejects.toThrow('Choose at least one cleaning type')
  })

  it('keeps the database error code for the message shown to the user', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Choose at least one cleaning type', code: '22023' },
      }),
    }
    const error = await createCleaningJob(client as unknown as AppSupabaseClient, payload).catch(
      (caught: unknown) => caught,
    )
    expect(error).toBeInstanceOf(CreateJobError)
    expect((error as CreateJobError).code).toBe('22023')
  })
})

describe('useCreateCleaningJob', () => {
  it('saves the job and refreshes the cached job lists', async () => {
    rpc.mockResolvedValue({ data: 'job-2', error: null })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useCreateCleaningJob(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(payload)
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(rpc).toHaveBeenCalledWith('create_cleaning_job', { p_payload: payload })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
  })

  it('reports the error and does not refresh the lists when the save fails', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: 'new row violates row-level security policy' },
    })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useCreateCleaningJob(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(payload).catch(() => undefined)
    })

    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })
    expect(result.current.error?.message).toBe('new row violates row-level security policy')
    expect(invalidate).not.toHaveBeenCalled()
  })
})
