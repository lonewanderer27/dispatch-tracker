import { describe, expect, it } from 'vitest'
import type { Company, CompanySubcontractor } from '@/types/db'
import {
  sameIds,
  subcontractorIds,
  subcontractorOptions,
  worksForCompanyIds,
  worksForOptions,
} from '@/features/companies/utils/subcontractorOptions'

function company(id: string): Company {
  return {
    id,
    name: `Company ${id}`,
    color_motif: 'default',
    default: false,
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
  }
}

// me: being edited. mine: works for me. free: no links. boss: has a subcontractor (taken).
const ALL = [company('me'), company('mine'), company('free'), company('boss'), company('taken')]
const LINKS: CompanySubcontractor[] = [
  { company_id: 'me', subcontractor_id: 'mine' },
  { company_id: 'boss', subcontractor_id: 'taken' },
]

describe('subcontractorOptions', () => {
  it('offers free companies and companies that already work for other parents', () => {
    expect(subcontractorOptions(ALL, LINKS, 'me').map((c) => c.id)).toEqual([
      'mine',
      'free',
      'taken',
    ])
  })

  it('never offers the company itself', () => {
    expect(subcontractorOptions(ALL, LINKS, 'me').map((c) => c.id)).not.toContain('me')
  })

  it('does not offer a company that has subcontractors of its own', () => {
    expect(subcontractorOptions(ALL, LINKS, 'me').map((c) => c.id)).not.toContain('boss')
  })
})

describe('worksForOptions', () => {
  it('offers companies that do not work for anyone else, excluding itself', () => {
    expect(worksForOptions(ALL, LINKS, 'taken').map((c) => c.id)).toEqual(['me', 'free', 'boss'])
  })

  it('excludes subcontractors when creating a new company', () => {
    expect(worksForOptions(ALL, LINKS).map((c) => c.id)).toEqual(['me', 'free', 'boss'])
  })
})

describe('subcontractorIds & worksForCompanyIds', () => {
  it('lists subcontractors and parents in company order', () => {
    expect(subcontractorIds(ALL, LINKS, 'me')).toEqual(['mine'])
    expect(subcontractorIds(ALL, LINKS, 'free')).toEqual([])
    const shared: CompanySubcontractor[] = [
      ...LINKS,
      { company_id: 'me', subcontractor_id: 'taken' },
    ]
    expect(worksForCompanyIds(ALL, shared, 'taken')).toEqual(['me', 'boss'])
    expect(worksForCompanyIds(ALL, shared, 'me')).toEqual([])
  })
})

describe('sameIds', () => {
  it('ignores order', () => {
    expect(sameIds(['a', 'b'], ['b', 'a'])).toBe(true)
  })

  it('tells different lists apart', () => {
    expect(sameIds(['a'], ['a', 'b'])).toBe(false)
    expect(sameIds(['a', 'b'], ['a', 'c'])).toBe(false)
    expect(sameIds([], [])).toBe(true)
  })
})
