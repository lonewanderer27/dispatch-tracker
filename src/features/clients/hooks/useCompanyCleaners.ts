import { useList } from '@refinedev/core'
import { compareCleaners } from '@/shared/cleaner/cleanerOrder'
import type { Cleaner } from '@/types/db'

/** A company_cleaners row with the cleaner it links to. */
interface CompanyCleanerLink {
  cleaners: Cleaner | null
}

/**
 * The cleaners who work for one company, in name order. Loads nothing until a company is chosen,
 * and `isLoaded` is false until then, so nobody is offered for a client with no company.
 */
export function useCompanyCleaners(companyId: string | undefined): {
  cleaners: Cleaner[]
  isLoaded: boolean
} {
  const { result, query } = useList<CompanyCleanerLink>({
    resource: 'company_cleaners',
    pagination: { mode: 'off' },
    filters: companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [],
    meta: { select: 'cleaner_id, cleaners(id, first_name, middle_name, last_name)' },
    queryOptions: { enabled: Boolean(companyId) },
  })
  return {
    cleaners: result.data
      .flatMap((link) => (link.cleaners ? [link.cleaners] : []))
      .sort(compareCleaners),
    isLoaded: query.isSuccess,
  }
}
