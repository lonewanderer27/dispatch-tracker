import { describe, expect, it } from 'vitest'
import type { Company } from '@/types/db'
import { buildCompanyTree, parentIds } from '@/features/companies/utils/companyTree'

function company(id: string, worksFor: string | null = null): Company {
  return {
    id,
    name: `Company ${id}`,
    color_motif: 'default',
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
    works_for_company_id: worksFor,
  }
}

describe('buildCompanyTree', () => {
  it('returns an empty tree for no companies', () => {
    expect(buildCompanyTree([])).toEqual([])
  })

  it('keeps companies with no parent at the top level, in order', () => {
    const tree = buildCompanyTree([company('b'), company('a')])
    expect(tree.map((node) => node.id)).toEqual(['b', 'a'])
    expect(tree[0]?.children).toBeUndefined()
  })

  it('nests a subcontractor under its parent and not at the top level', () => {
    const tree = buildCompanyTree([company('s', 'p'), company('p'), company('x')])
    expect(tree.map((node) => node.id)).toEqual(['p', 'x'])
    expect(tree[0]?.children?.map((node) => node.id)).toEqual(['s'])
  })

  it('keeps the input order among subcontractors', () => {
    const tree = buildCompanyTree([company('p'), company('s2', 'p'), company('s1', 'p')])
    expect(tree[0]?.children?.map((node) => node.id)).toEqual(['s2', 's1'])
  })

  it('nests a chain of two levels', () => {
    const tree = buildCompanyTree([company('top'), company('mid', 'top'), company('low', 'mid')])
    expect(tree[0]?.children?.[0]?.children?.[0]?.id).toBe('low')
  })

  it('shows a company whose parent is not in the list at the top level', () => {
    const tree = buildCompanyTree([company('s', 'missing')])
    expect(tree.map((node) => node.id)).toEqual(['s'])
  })

  it('does not change the companies it is given', () => {
    const input = [company('p'), company('s', 'p')]
    buildCompanyTree(input)
    expect(input[0]).not.toHaveProperty('children')
  })
})

describe('parentIds', () => {
  it('lists every company that has subcontractors, at any depth', () => {
    const tree = buildCompanyTree([
      company('top'),
      company('mid', 'top'),
      company('low', 'mid'),
      company('solo'),
    ])
    expect(parentIds(tree)).toEqual(['top', 'mid'])
  })

  it('is empty when nobody works for anybody', () => {
    expect(parentIds(buildCompanyTree([company('a'), company('b')]))).toEqual([])
  })
})
