import { describe, expect, it } from 'vitest'
import { jobToFormValues, type EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'

const job = {
  id: 'j1',
  schedule: '2026-02-01T15:30:00+00:00',
  client_id: 'd1',
  property_id: 'p1',
  contact_id: null,
  cleaning_status_id: 's1',
  est_hours: 4,
  cleaners_needed: 2,
  rate: 75.5,
  pets: 'Two cats',
  description: 'Back door',
  created_at: '2026-01-01T00:00:00+00:00',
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
      est_hours: 4,
      rate: 75.5,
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
})
