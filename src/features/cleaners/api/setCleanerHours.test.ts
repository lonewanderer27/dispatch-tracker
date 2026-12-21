import { describe, expect, it, vi } from 'vitest'
import { setCleanerHours } from '@/features/cleaners/api/setCleanerHours'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('setCleanerHours', () => {
  it('calls set_cleaner_hours with ongoing end date omitted', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'h1', error: null }) }
    const id = await setCleanerHours(client as unknown as AppSupabaseClient, {
      cleanerId: 'k1',
      hours: 32,
      effectiveFrom: '2026-12-21',
      effectiveTo: null,
    })
    expect(id).toBe('h1')
    expect(client.rpc).toHaveBeenCalledWith('set_cleaner_hours', {
      p_cleaner_id: 'k1',
      p_hours: 32,
      p_effective_from: '2026-12-21',
      p_effective_to: undefined,
    })
  })

  it('passes p_effective_to when an end date is provided', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'h2', error: null }) }
    await setCleanerHours(client as unknown as AppSupabaseClient, {
      cleanerId: 'k1',
      hours: 20,
      effectiveFrom: '2027-01-01',
      effectiveTo: '2027-01-15',
    })
    expect(client.rpc).toHaveBeenCalledWith('set_cleaner_hours', {
      p_cleaner_id: 'k1',
      p_hours: 20,
      p_effective_from: '2027-01-01',
      p_effective_to: '2027-01-15',
    })
  })

  it('throws the database message when refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'You do not have permission to change cleaner hours' },
      }),
    }
    await expect(
      setCleanerHours(client as unknown as AppSupabaseClient, {
        cleanerId: 'k1',
        hours: 40,
        effectiveFrom: '2026-12-21',
        effectiveTo: null,
      }),
    ).rejects.toThrow('You do not have permission to change cleaner hours')
  })
})
