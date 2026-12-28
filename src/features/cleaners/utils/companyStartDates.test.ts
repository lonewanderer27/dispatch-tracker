import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import {
  buildCompanyStartedAtPayload,
  startedAtToIso,
  toInitialCompanyStartedAt,
} from '@/features/cleaners/utils/companyStartDates'

describe('startedAtToIso', () => {
  it('converts a calendar day to noon in the preferred time zone', () => {
    expect(startedAtToIso(dayjs('2026-01-15'), 'America/Edmonton')).toBe('2026-01-15T19:00:00.000Z')
    expect(startedAtToIso(dayjs('2026-07-15'), 'America/Edmonton')).toBe('2026-07-15T18:00:00.000Z')
  })
})

describe('buildCompanyStartedAtPayload', () => {
  it('serializes picked dates for selected companies', () => {
    expect(
      buildCompanyStartedAtPayload({
        companyIds: ['co1', 'co2'],
        pickedDates: {
          co1: dayjs('2026-01-15'),
          co2: dayjs('2026-02-20'),
          co3: dayjs('2026-03-01'),
        },
        timeZone: 'America/Edmonton',
      }),
    ).toEqual({
      co1: '2026-01-15T19:00:00.000Z',
      co2: '2026-02-20T19:00:00.000Z',
    })
  })

  it('omits unchanged existing links and returns undefined when nothing changed', () => {
    expect(
      buildCompanyStartedAtPayload({
        companyIds: ['co1'],
        pickedDates: { co1: dayjs('2026-01-15') },
        initialIsoDates: { co1: '2026-01-15' },
        timeZone: 'America/Edmonton',
      }),
    ).toBeUndefined()

    expect(
      buildCompanyStartedAtPayload({
        companyIds: ['co1', 'co2'],
        pickedDates: {
          co1: dayjs('2026-01-15'),
          co2: dayjs('2025-12-01'),
        },
        initialIsoDates: { co1: '2026-01-15' },
        timeZone: 'America/Edmonton',
      }),
    ).toEqual({
      co2: '2025-12-01T19:00:00.000Z',
    })
  })
})

describe('toInitialCompanyStartedAt', () => {
  it('maps saved timestamps into form Dayjs values and YYYY-MM-DD baselines in timeZone', () => {
    const result = toInitialCompanyStartedAt(
      [{ company_id: 'co1', created_at: '2026-01-15T03:00:00+00:00' }],
      'America/Edmonton',
    )
    expect(result.isoDates).toEqual({ co1: '2026-01-14' })
    expect(result.formDates.co1?.format('YYYY-MM-DD')).toBe('2026-01-14')
  })
})
