import type { Company, CompanySubcontractor } from '@/types/db'

/**
 * The companies that can be picked as subcontractors of `companyId`: not the company itself, and
 * not a company that has subcontractors of its own. A company that already works for other parents
 * may also work for `companyId`.
 */
export function subcontractorOptions(
  companies: readonly Company[],
  links: readonly CompanySubcontractor[],
  companyId: string,
): Company[] {
  const parents = new Set(links.map((link) => link.company_id))
  return companies.filter((company) => company.id !== companyId && !parents.has(company.id))
}

/**
 * The companies that `companyId` (or a new company when `companyId` is undefined) can work for:
 * not itself, and not a company that works for another company (so no two-level chains form).
 */
export function worksForOptions(
  companies: readonly Company[],
  links: readonly CompanySubcontractor[],
  companyId?: string,
): Company[] {
  const subcontractors = new Set(links.map((link) => link.subcontractor_id))
  return companies.filter((company) => company.id !== companyId && !subcontractors.has(company.id))
}

/** The ids of the companies that work for `companyId`, in the order of `companies`. */
export function subcontractorIds(
  companies: readonly Company[],
  links: readonly CompanySubcontractor[],
  companyId: string,
): string[] {
  const ids = new Set(
    links.filter((link) => link.company_id === companyId).map((link) => link.subcontractor_id),
  )
  return companies.filter((company) => ids.has(company.id)).map((company) => company.id)
}

/** The ids of the parent companies that `companyId` works for, in the order of `companies`. */
export function worksForCompanyIds(
  companies: readonly Company[],
  links: readonly CompanySubcontractor[],
  companyId: string,
): string[] {
  const ids = new Set(
    links.filter((link) => link.subcontractor_id === companyId).map((link) => link.company_id),
  )
  return companies.filter((company) => ids.has(company.id)).map((company) => company.id)
}

/** True when both lists hold the same ids, in any order. */
export function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && [...a].sort().join() === [...b].sort().join()
}
