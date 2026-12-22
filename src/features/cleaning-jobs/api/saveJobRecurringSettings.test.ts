import { describe, expect, it, vi } from 'vitest'
import {
  saveJobRecurringSettings,
  toEffectivePeriod,
} from '@/features/cleaning-jobs/api/saveJobRecurringSettings'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('toEffectivePeriod', () => {
  it('formats bounded, half-bounded, and null ranges', () => {
    expect(toEffectivePeriod(null, null)).toBeNull()
    expect(toEffectivePeriod('2026-01-01', null)).toBe('[2026-01-01,)')
    expect(toEffectivePeriod(null, '2026-03-31')).toBe('(,2026-03-31]')
    expect(toEffectivePeriod('2026-01-01', '2026-03-31')).toBe('[2026-01-01,2026-03-31]')
  })

  it('rejects impossible calendar dates and end dates before start dates', () => {
    expect(() => toEffectivePeriod('2026-04-01', '2026-03-31')).toThrow(
      'Effective end date cannot be before the start date',
    )
    expect(() => toEffectivePeriod('2026-02-31', null)).toThrow(/valid YYYY-MM-DD/)
    expect(() => toEffectivePeriod(null, 'not-a-date')).toThrow(/valid YYYY-MM-DD/)
  })
})

describe('saveJobRecurringSettings', () => {
  it('calls set_cleaning_job_recurring_settings RPC when recurringTypeId is provided', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null })
    const client = { rpc } as unknown as AppSupabaseClient

    await saveJobRecurringSettings(client, {
      jobId: 'j1',
      recurringTypeId: 'rt-weekly',
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-03-31',
    })

    expect(rpc).toHaveBeenCalledWith('set_cleaning_job_recurring_settings', {
      p_job_id: 'j1',
      p_recurring_type_id: 'rt-weekly',
      p_effective_from: '2026-01-01',
      p_effective_to: '2026-03-31',
    })
  })

  it('calls RPC without recurring type or bounds when recurringTypeId is null', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null })
    const client = { rpc } as unknown as AppSupabaseClient

    await saveJobRecurringSettings(client, {
      jobId: 'j1',
      recurringTypeId: null,
      effectiveFrom: null,
      effectiveTo: null,
    })

    expect(rpc).toHaveBeenCalledWith('set_cleaning_job_recurring_settings', {
      p_job_id: 'j1',
      p_recurring_type_id: undefined,
      p_effective_from: undefined,
      p_effective_to: undefined,
    })
  })

  it('rejects invalid or reversed bounds on the client before calling RPC', async () => {
    const rpc = vi.fn()
    const client = { rpc } as unknown as AppSupabaseClient

    await expect(
      saveJobRecurringSettings(client, {
        jobId: 'j1',
        recurringTypeId: 'rt-weekly',
        effectiveFrom: '2026-02-31',
        effectiveTo: null,
      }),
    ).rejects.toThrow(/valid YYYY-MM-DD/)

    await expect(
      saveJobRecurringSettings(client, {
        jobId: 'j1',
        recurringTypeId: 'rt-weekly',
        effectiveFrom: '2026-04-01',
        effectiveTo: '2026-03-31',
      }),
    ).rejects.toThrow('Effective end date cannot be before the start date')

    await expect(
      saveJobRecurringSettings(client, {
        jobId: 'j1',
        recurringTypeId: null,
        effectiveFrom: '2026-01-01',
        effectiveTo: null,
      }),
    ).rejects.toThrow('Choose a recurring type when setting an effective period')

    expect(rpc).not.toHaveBeenCalled()
  })

  it('maps RPC errors through jobSaveErrorMessage', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: { message: 'rls', code: '42501' } })
    const client = { rpc } as unknown as AppSupabaseClient

    await expect(
      saveJobRecurringSettings(client, {
        jobId: 'j1',
        recurringTypeId: 'rt-weekly',
        effectiveFrom: null,
        effectiveTo: null,
      }),
    ).rejects.toThrow('You do not have permission to change cleaning jobs.')
  })
})
