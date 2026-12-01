import { describe, expect, it } from 'vitest'
import { duplicateMessage } from '@/app/providers/duplicateMessages'

describe('duplicateMessage', () => {
  it('explains a duplicate client', () => {
    expect(
      duplicateMessage({
        code: '23505',
        message: 'duplicate key value violates unique constraint "clients_company_name_key"',
      }),
    ).toBe('A client with this name already exists for this company.')
  })

  it('explains a duplicate contact', () => {
    expect(
      duplicateMessage({
        code: '23505',
        message: 'duplicate key value violates unique constraint "contacts_client_person_key"',
      }),
    ).toBe('This contact already exists for this client.')
  })

  it('leaves other unique violations alone', () => {
    expect(
      duplicateMessage({
        code: '23505',
        message: 'duplicate key value violates unique constraint "companies_name_key"',
      }),
    ).toBeUndefined()
  })

  it('leaves other errors alone, even with the same wording', () => {
    expect(
      duplicateMessage({
        code: '42501',
        message: 'unique constraint "clients_company_name_key"',
      }),
    ).toBeUndefined()
    expect(duplicateMessage(new Error('network down'))).toBeUndefined()
    expect(duplicateMessage(undefined)).toBeUndefined()
  })
})
