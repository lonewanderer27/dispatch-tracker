import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import type { CleaningJobFormValues } from '@/features/cleaning-jobs/utils/createJobForm'
import {
  buildCreateJobPayload,
  scheduleToIso,
} from '@/features/cleaning-jobs/utils/createJobPayload'

// The daylight-saving cases use America/Denver, not Edmonton. Alberta stopped changing its clocks
// in tzdata 2026c (permanent UTC-6 from 1 November 2026), so Edmonton has no November change any
// more, and its December offset depends on the tzdata version. Denver keeps the Mountain rules.
describe('scheduleToIso', () => {
  it('reads the picked time as wall-clock time in the given zone', () => {
    const nineAm = dayjs('2026-12-01T09:00:00')
    expect(scheduleToIso(nineAm, 'America/Denver')).toBe('2026-12-01T16:00:00.000Z')
    expect(scheduleToIso(nineAm, 'UTC')).toBe('2026-12-01T09:00:00.000Z')
    expect(scheduleToIso(nineAm, 'Australia/Sydney')).toBe('2026-11-30T22:00:00.000Z')
  })

  it('moves a time that does not exist on the spring-forward day forward an hour', () => {
    // 2:30 AM does not exist on 8 March 2026 in Denver (the clocks jump from 2:00 to 3:00).
    expect(scheduleToIso(dayjs('2026-03-08T02:30:00'), 'America/Denver')).toBe(
      '2026-03-08T09:30:00.000Z',
    )
  })

  it('takes the later (standard-time) of two matching times on the fall-back day', () => {
    // 1:30 AM happens twice on 1 November 2026 in Denver; the later one is used.
    expect(scheduleToIso(dayjs('2026-11-01T01:30:00'), 'America/Denver')).toBe(
      '2026-11-01T08:30:00.000Z',
    )
  })

  it('follows daylight saving time', () => {
    expect(scheduleToIso(dayjs('2026-07-01T09:00:00'), 'America/Denver')).toBe(
      '2026-07-01T15:00:00.000Z',
    )
  })
})

const base: CleaningJobFormValues = {
  schedule: dayjs('2026-12-01T09:00:00'),
  company_id: 'co1',
  cleaning_type_ids: ['ct1', 'ct2'],
  hours: 3,
  total_rate: 150,
}

describe('buildCreateJobPayload: existing client', () => {
  it('sends ids for the client, contact and property', () => {
    expect(
      buildCreateJobPayload(
        {
          ...base,
          client_id: 'cl1',
          contact_id: 'k1',
          property_id: 'p1',
          cleaner_ids: ['z1'],
          notes: '  Bring ladder ',
        },
        'America/Denver',
      ),
    ).toEqual({
      schedule: '2026-12-01T16:00:00.000Z',
      company_id: 'co1',
      cleaning_type_ids: ['ct1', 'ct2'],
      hours: 3,
      total_rate: 150,
      notes: 'Bring ladder',
      pets: null,
      cleaner_ids: ['z1'],
      client: { id: 'cl1' },
      contact: { id: 'k1' },
      property: { id: 'p1' },
    })
  })

  it('sends the pets trimmed, and blank pets as null', () => {
    const withPets = buildCreateJobPayload(
      { ...base, client_id: 'cl1', contact_id: 'k1', property_id: 'p1', pets: ' Two dogs ' },
      'UTC',
    )
    expect(withPets.pets).toBe('Two dogs')
    const blank = buildCreateJobPayload(
      { ...base, client_id: 'cl1', contact_id: 'k1', property_id: 'p1', pets: '   ' },
      'UTC',
    )
    expect(blank.pets).toBeNull()
  })

  it('sends no cleaners and null notes when none were given', () => {
    const payload = buildCreateJobPayload(
      { ...base, client_id: 'cl1', contact_id: 'k1', property_id: 'p1', notes: '   ' },
      'UTC',
    )
    expect(payload.cleaner_ids).toEqual([])
    expect(payload.notes).toBeNull()
  })

  it('sends a typed-in new contact and property under the existing client', () => {
    const payload = buildCreateJobPayload(
      {
        ...base,
        client_id: 'cl1',
        new_contact: { first_name: ' Nia ', last_name: 'Fox ', contact_no: ' 555-0199 ' },
        new_property: {
          property_type_id: 'pt1',
          sqft: 800,
          address_line_1: ' 44 Side St ',
          address_line_2: '',
          city: 'Edmonton',
          province_state: 'AB',
          postal_code: 'T5J 0N3',
          country_code: 'ca',
          parking_instructions: ' Gate 4 ',
        },
      },
      'UTC',
    )
    expect(payload.client).toEqual({ id: 'cl1' })
    expect(payload.contact).toEqual({
      first_name: 'Nia',
      last_name: 'Fox',
      contact_no: '555-0199',
      messenger_link: null,
      whatsapp: null,
    })
    expect(payload.property).toEqual({
      property_type_id: 'pt1',
      sqft: 800,
      address_line_1: '44 Side St',
      address_line_2: null,
      city: 'Edmonton',
      province_state: 'AB',
      postal_code: 'T5J 0N3',
      country_code: 'CA',
      parking_instructions: 'Gate 4',
    })
  })

  it("sends a typed-in new contact's Messenger link and WhatsApp, trimmed, with blanks as null", () => {
    const contactFields = (channels: { messenger_link?: string; whatsapp?: string }) =>
      buildCreateJobPayload(
        {
          ...base,
          client_id: 'cl1',
          new_contact: { first_name: 'Nia', last_name: 'Fox', contact_no: '555-0199', ...channels },
          new_property: {
            property_type_id: 'pt1',
            sqft: 800,
            address_line_1: '44 Side St',
            address_line_2: '',
            city: 'Edmonton',
            province_state: 'AB',
            postal_code: 'T5J 0N3',
            country_code: 'CA',
            parking_instructions: '',
          },
        },
        'UTC',
      ).contact
    expect(
      contactFields({ messenger_link: ' https://m.me/nia ', whatsapp: ' +61 400 000 000 ' }),
    ).toEqual({
      first_name: 'Nia',
      last_name: 'Fox',
      contact_no: '555-0199',
      messenger_link: 'https://m.me/nia',
      whatsapp: '+61 400 000 000',
    })
    expect(contactFields({ messenger_link: '  ', whatsapp: '' })).toMatchObject({
      messenger_link: null,
      whatsapp: null,
    })
  })

  it('sends the chosen contact and property by id when no new ones are typed', () => {
    const payload = buildCreateJobPayload(
      { ...base, client_id: 'cl1', contact_id: 'k1', property_id: 'p1' },
      'UTC',
    )
    expect(payload.contact).toEqual({ id: 'k1' })
    expect(payload.property).toEqual({ id: 'p1' })
  })
})

describe('buildCreateJobPayload: new client', () => {
  it('sends the client name, contact and property, trimmed, with blanks as null', () => {
    const payload = buildCreateJobPayload(
      {
        ...base,
        new_client: { first_name: ' Nia ', last_name: ' Fox ' },
        new_contact: { contact_no: '555-0199' },
        new_property: {
          property_type_id: 'pt1',
          sqft: 1200,
          address_line_1: ' 9 New St ',
          address_line_2: '  ',
          city: 'Edmonton',
          province_state: 'AB',
          postal_code: 'T5J 0N3',
          country_code: 'ca',
          parking_instructions: '',
        },
      },
      'UTC',
    )
    expect(payload.client).toEqual({ name: 'Nia Fox' })
    expect(payload.contact).toEqual({
      first_name: 'Nia',
      last_name: 'Fox',
      contact_no: '555-0199',
    })
    expect(payload.property).toEqual({
      property_type_id: 'pt1',
      sqft: 1200,
      address_line_1: '9 New St',
      address_line_2: null,
      city: 'Edmonton',
      province_state: 'AB',
      postal_code: 'T5J 0N3',
      country_code: 'CA',
      parking_instructions: null,
    })
  })

  it('sends null sqft when square feet is omitted', () => {
    const payload = buildCreateJobPayload(
      {
        ...base,
        new_client: { first_name: 'Nia', last_name: 'Fox' },
        new_contact: { contact_no: '555-0199' },
        new_property: {
          property_type_id: 'pt1',
          address_line_1: '9 New St',
          city: 'Edmonton',
          province_state: 'AB',
          postal_code: 'T5J 0N3',
          country_code: 'ca',
        },
      },
      'UTC',
    )
    expect(payload.property).toMatchObject({
      property_type_id: 'pt1',
      sqft: null,
    })
  })
})

describe('buildCreateJobPayload: recurring fields', () => {
  it('omits recurring fields when recurring_type_id is unset and includes them with bounds when set', () => {
    const oneTime = buildCreateJobPayload(
      { ...base, client_id: 'cl1', contact_id: 'k1', property_id: 'p1' },
      'UTC',
    )
    expect(oneTime).not.toHaveProperty('recurring_type_id')

    const bounded = buildCreateJobPayload(
      {
        ...base,
        client_id: 'cl1',
        contact_id: 'k1',
        property_id: 'p1',
        recurring_type_id: 'rt-weekly',
        effective_from: dayjs('2026-01-01'),
        effective_to: dayjs('2026-03-31'),
      },
      'UTC',
    )
    expect(bounded).toMatchObject({
      recurring_type_id: 'rt-weekly',
      effective_from: '2026-01-01',
      effective_to: '2026-03-31',
    })

    const openEnded = buildCreateJobPayload(
      {
        ...base,
        client_id: 'cl1',
        contact_id: 'k1',
        property_id: 'p1',
        recurring_type_id: 'rt-weekly',
        effective_from: dayjs('2026-01-01'),
      },
      'UTC',
    )
    expect(openEnded).toMatchObject({
      recurring_type_id: 'rt-weekly',
      effective_from: '2026-01-01',
      effective_to: null,
    })
  })

  it('throws on invalid effective dates or reversed bounds', () => {
    expect(() =>
      buildCreateJobPayload(
        {
          ...base,
          client_id: 'cl1',
          contact_id: 'k1',
          property_id: 'p1',
          recurring_type_id: 'rt-weekly',
          effective_from: dayjs('invalid'),
        },
        'UTC',
      ),
    ).toThrow('Invalid effective start date')

    expect(() =>
      buildCreateJobPayload(
        {
          ...base,
          client_id: 'cl1',
          contact_id: 'k1',
          property_id: 'p1',
          recurring_type_id: 'rt-weekly',
          effective_from: dayjs('2026-04-01'),
          effective_to: dayjs('2026-03-31'),
        },
        'UTC',
      ),
    ).toThrow('Effective end date cannot be before start date')
  })
})

describe('buildCreateJobPayload: incomplete form', () => {
  it('throws when a required value is missing', () => {
    expect(() => buildCreateJobPayload({ ...base, client_id: 'cl1' }, 'UTC')).toThrow(
      'Missing contact',
    )
    expect(() =>
      buildCreateJobPayload({ ...base, company_id: undefined, client_id: 'cl1' }, 'UTC'),
    ).toThrow('Missing company')
    expect(() =>
      buildCreateJobPayload(
        {
          ...base,
          new_client: { first_name: 'Nia' },
          new_contact: { contact_no: '555-0199' },
          new_property: {},
        },
        'UTC',
      ),
    ).toThrow('Missing last name')
  })
})
