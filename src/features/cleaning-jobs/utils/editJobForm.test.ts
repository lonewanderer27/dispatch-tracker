import { describe, expect, it } from 'vitest'
import {
  jobToFormValues,
  unwrapRecurringJob,
  type EditJobRow,
} from '@/features/cleaning-jobs/utils/editJobForm'

const job = {
  id: 'j1',
  schedule: '2026-02-01T15:30:00+00:00',
  client_id: 'd1',
  property_id: 'p1',
  contact_id: null,
  cleaning_status_id: 's1',
  hours: 4,
  cleaners_needed: 2,
  total_rate: 75.5,
  pets: 'Two cats',
  description: 'Back door',
  created_at: '2026-01-01T00:00:00+00:00',
  cancellation_reason: null,
  rescheduled_to_job_id: null,
  clients: { name: 'Client One', company_id: 'c1', companies: { name: 'Test Co' } },
  cleaning_job_cleaning_types: [{ cleaning_type_id: 't1' }, { cleaning_type_id: 't2' }],
  cleaning_job_assignments: [
    {
      cleaner_id: 'k1',
      cleaners: { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'In' },
    },
  ],
} satisfies EditJobRow

describe('jobToFormValues', () => {
  it('maps the job and its child rows to form values', () => {
    const values = jobToFormValues(job, 'UTC')
    expect(values).toMatchObject({
      cleaning_status_id: 's1',
      cleaning_type_ids: ['t1', 't2'],
      contact_id: undefined,
      property_id: 'p1',
      hours: 4,
      total_rate: 75.5,
      notes: 'Back door',
      pets: 'Two cats',
      cleaner_ids: ['k1'],
    })
  })

  it('shows the schedule as wall-clock time in the given zone', () => {
    expect(jobToFormValues(job, 'UTC').schedule?.format('YYYY-MM-DD HH:mm')).toBe(
      '2026-02-01 15:30',
    )
    expect(jobToFormValues(job, 'America/Edmonton').schedule?.format('YYYY-MM-DD HH:mm')).toBe(
      '2026-02-01 08:30',
    )
  })

  it('unwraps recurring_cleaning_jobs from object or array embeds and parses effective_period bounds', () => {
    const recurring = {
      id: 'r1',
      recurring_type_id: 'rt-w',
      effective_period: '[2026-01-01,2026-04-01)',
      next_cleaning_job_id: null,
      recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
    }
    expect(unwrapRecurringJob(null)).toBeNull()
    expect(unwrapRecurringJob([])).toBeNull()
    expect(unwrapRecurringJob([recurring])).toEqual(recurring)

    const withBounds = jobToFormValues({ ...job, recurring_cleaning_jobs: [recurring] }, 'UTC')
    expect(withBounds.recurring_type_id).toBe('rt-w')
    expect(withBounds.effective_from?.format('YYYY-MM-DD')).toBe('2026-01-01')
    expect(withBounds.effective_to?.format('YYYY-MM-DD')).toBe('2026-03-31')

    const openStart = jobToFormValues(
      { ...job, recurring_cleaning_jobs: { ...recurring, effective_period: '(,2026-06-30]' } },
      'UTC',
    )
    expect(openStart.effective_from).toBeUndefined()
    expect(openStart.effective_to?.format('YYYY-MM-DD')).toBe('2026-06-30')
  })
})
