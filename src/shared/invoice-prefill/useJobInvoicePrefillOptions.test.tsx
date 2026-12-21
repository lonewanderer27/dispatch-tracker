import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'

const useUserCompany = vi.fn()
const useList = vi.fn()

vi.mock('@/shared/auth/useUserCompany', () => ({
  useUserCompany: () => useUserCompany() as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useList: (options: unknown) => useList(options) as unknown,
}))

describe('useJobInvoicePrefillOptions', () => {
  it('returns the user company id and every parent company it works for', () => {
    useUserCompany.mockReturnValue({ isLoaded: true, companyId: 'tidy' })
    useList.mockReturnValue({
      result: {
        data: [
          { company_id: 'maids', subcontractor_id: 'tidy' },
          { company_id: 'diamond', subcontractor_id: 'tidy' },
          { company_id: 'other', subcontractor_id: 'someone-else' },
        ],
      },
    })

    const { result } = renderHook(() => useJobInvoicePrefillOptions())
    expect(result.current).toEqual({
      isLoaded: true,
      userCompanyId: 'tidy',
      worksForCompanyIds: ['maids', 'diamond'],
    })
  })
})
