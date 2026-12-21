import { useMemo } from 'react'
import { useList } from '@refinedev/core'
import { useUserCompany } from '@/shared/auth/useUserCompany'
import type { CompanySubcontractor } from '@/types/db'

/**
 * Returns the signed-in user's company (`profiles.company_id`) and the parent company IDs it
 * works for as a subcontractor, so invoice creation URLs pre-fill Issued by and Bill to.
 */
export function useJobInvoicePrefillOptions() {
  const { companyId: userCompanyId, isLoaded } = useUserCompany()
  const { result: linksResult } = useList<CompanySubcontractor>({
    resource: 'company_subcontractors',
    pagination: { mode: 'off' },
    liveMode: 'off',
    queryOptions: { enabled: Boolean(userCompanyId) },
  })

  const worksForCompanyIds = useMemo(
    () =>
      userCompanyId
        ? linksResult.data
            .filter((link) => link.subcontractor_id === userCompanyId)
            .map((link) => link.company_id)
        : [],
    [linksResult.data, userCompanyId],
  )

  return {
    isLoaded,
    userCompanyId,
    worksForCompanyIds,
  }
}
