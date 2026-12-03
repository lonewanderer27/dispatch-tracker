import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import { buildUpdateJobPayload } from '@/features/cleaning-jobs/utils/editJobPayload'

const base = {
  schedule: dayjs('2026-02-01T08:30:00'),
  cleaning_status_id: 's1',
  cleaning_type_ids: ['t1'],
  contact_id: 'c1',
  property_id: 'p1',
  est_hours: 4,
  rate: 75.5,
}

describe('buildUpdateJobPayload', () => {
  it('builds the payload and reads the schedule in the given zone', () => {
    expect(
      buildUpdateJobPayload(
        {
          ...base,
          notes: ' Back door ',
          pets: ' Two cats ',
          cleaner_ids: ['k1'],
          contact_id: 'c1',
        },
        'America/Edmonton',
      ),
    ).toEqual({
      schedule: '2026-02-01T15:30:00.000Z',
      cleaning_status_id: 's1',
      cleaning_type_ids: ['t1'],
      est_hours: 4,
      rate: 75.5,
      notes: 'Back door',
      pets: 'Two cats',
      cleaner_ids: ['k1'],
      contact_id: 'c1',
      property_id: 'p1',
    })
  })

  it('sends blank notes and pets as null and no cleaners as an empty list', () => {
    const payload = buildUpdateJobPayload({ ...base, notes: '  ' }, 'UTC')
    expect(payload.notes).toBeNull()
    expect(payload.pets).toBeNull()
    expect(payload.cleaner_ids).toEqual([])
  })

  it('throws when a required value is missing', () => {
    expect(() => buildUpdateJobPayload({ ...base, property_id: undefined }, 'UTC')).toThrow(
      'Missing property',
    )
    expect(() => buildUpdateJobPayload({ ...base, contact_id: undefined }, 'UTC')).toThrow(
      'Missing contact',
    )
  })
})
