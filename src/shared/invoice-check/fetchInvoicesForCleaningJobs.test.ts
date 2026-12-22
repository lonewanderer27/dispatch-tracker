import { describe, expect, it, vi } from 'vitest'
import { fetchInvoicesForCleaningJobs } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchInvoicesForCleaningJobs', () => {
  it('returns an empty list without calling rpc when no job ids are given', async () => {
    const rpc = vi.fn()
    const client = { rpc } as unknown as AppSupabaseClient
    await expect(fetchInvoicesForCleaningJobs(client, [])).resolves.toEqual([])
    expect(rpc).not.toHaveBeenCalled()
  })

  it('deduplicates job ids, excludes void by default, and maps rows', async () => {
    const row = {
      id: 'i1',
      invoice_number: 'TT-20261201-01',
      invoice_date: '2026-12-01',
      due_date: null,
      bill_to_name: 'Xavier Ashby',
      bill_to_kind: 'client',
      issued_by_name: 'The Tidy Team',
      total: 150,
      status_id: SENT_STATUS_ID,
      status_name: 'Sent',
      cleaning_job_ids: ['j1', 'j2'],
      total_job_count: 2,
      paid_amount: 0,
    }
    const rpc = vi.fn().mockResolvedValue({ data: [row], error: null })
    const client = { rpc } as unknown as AppSupabaseClient

    await expect(fetchInvoicesForCleaningJobs(client, ['j1', 'j2', 'j1'])).resolves.toEqual([row])
    expect(rpc).toHaveBeenCalledWith('get_invoices_for_cleaning_jobs', {
      p_cleaning_job_ids: ['j1', 'j2'],
      p_include_void: false,
    })
  })

  it('forwards includeVoid when requested', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null })
    const client = { rpc } as unknown as AppSupabaseClient

    await fetchInvoicesForCleaningJobs(client, ['j1'], { includeVoid: true })
    expect(rpc).toHaveBeenCalledWith('get_invoices_for_cleaning_jobs', {
      p_cleaning_job_ids: ['j1'],
      p_include_void: true,
    })
  })

  it('throws the database error message', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'permission denied' } })
    const client = { rpc } as unknown as AppSupabaseClient

    await expect(fetchInvoicesForCleaningJobs(client, ['j1'])).rejects.toThrow('permission denied')
  })
})
