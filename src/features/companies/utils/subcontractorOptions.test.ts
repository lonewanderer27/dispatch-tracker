import { describe, expect, it } from 'vitest'
import type { Company } from '@/types/db'
import {
  sameIds,
  subcontractorIds,
  subcontractorOptions,
} from '@/features/companies/utils/subcontractorOptions'

function company(id: string, worksFor: string | null = null): Company {
  return {
    id,
    name: `Company ${id}`,
    color_motif: 'default',
    works_for_company_id: worksFor,
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
  }
}

// me: the company being edited. mine: already works for me. free: works for nobody.
// boss: has a subcontractor (taken). taken: works for boss.
const ALL = [
  company('me'),
  company('mine', 'me'),
  company('free'),
  company('boss'),
  company('taken', 'boss'),
]

describe('subcontractorOptions', () => {
  it('offers a free company and a current subcontractor', () => {
    expect(subcontractorOptions(ALL, 'me').map((c) => c.id)).toEqual(['mine', 'free'])
  })

  it('never offers the company itself', () => {
    expect(subcontractorOptions(ALL, 'me').map((c) => c.id)).not.toContain('me')
  })

  it('does not offer a company that works for a different company', () => {
    expect(subcontractorOptions(ALL, 'me').map((c) => c.id)).not.toContain('taken')
  })

  it('does not offer a company that has subcontractors of its own', () => {
    expect(subcontractorOptions(ALL, 'me').map((c) => c.id)).not.toContain('boss')
  })
})

describe('subcontractorIds', () => {
  it('lists the companies that work for the company', () => {
    expect(subcontractorIds(ALL, 'me')).toEqual(['mine'])
    expect(subcontractorIds(ALL, 'free')).toEqual([])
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
