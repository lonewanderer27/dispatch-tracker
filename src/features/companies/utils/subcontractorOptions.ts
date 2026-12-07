import type { Company } from '@/types/db'

/**
 * The companies that can be picked as subcontractors of `companyId`: not the company itself, not a
 * company that works for a different company, and not a company that has subcontractors of its own.
 * Its current subcontractors are included.
 */
export function subcontractorOptions(companies: Company[], companyId: string): Company[] {
  const parents = new Set(
    companies.flatMap((company) =>
      company.works_for_company_id ? [company.works_for_company_id] : [],
    ),
  )
  return companies.filter(
    (company) =>
      company.id !== companyId &&
      (company.works_for_company_id === null || company.works_for_company_id === companyId) &&
      !parents.has(company.id),
  )
}

/** The ids of the companies that work for `companyId`, in the order of `companies`. */
export function subcontractorIds(companies: Company[], companyId: string): string[] {
  return companies
    .filter((company) => company.works_for_company_id === companyId)
    .map((company) => company.id)
}

/** True when both lists hold the same ids, in any order. */
export function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && [...a].sort().join() === [...b].sort().join()
}
