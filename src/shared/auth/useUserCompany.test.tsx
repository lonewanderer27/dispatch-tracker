import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useUserCompany } from '@/shared/auth/useUserCompany'

const useGetIdentity = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
}))

describe('useUserCompany', () => {
  it('returns isLoaded false until the identity loads', () => {
    useGetIdentity.mockReturnValue({ data: undefined })

    const { result } = renderHook(() => useUserCompany())
    expect(result.current).toEqual({ isLoaded: false, companyId: null })
  })

  it('returns the saved company_id once loaded', () => {
    useGetIdentity.mockReturnValue({
      data: { id: 'u1', companyId: 'b0000000-0000-0000-0000-000000000001' },
    })

    const { result } = renderHook(() => useUserCompany())
    expect(result.current).toEqual({
      isLoaded: true,
      companyId: 'b0000000-0000-0000-0000-000000000001',
    })
  })
})
