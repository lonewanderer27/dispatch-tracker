import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useUserCompany } from '@/shared/auth/useUserCompany'

const useGetIdentity = vi.fn()
const useOne = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
  useOne: (options: unknown) => useOne(options) as unknown,
}))

describe('useUserCompany', () => {
  it('returns isLoaded false until the profile loads', () => {
    useGetIdentity.mockReturnValue({ data: { id: 'u1' } })
    useOne.mockReturnValue({ result: undefined })

    const { result } = renderHook(() => useUserCompany())
    expect(result.current).toEqual({ isLoaded: false, companyId: null })
    expect(useOne).toHaveBeenCalledWith(
      expect.objectContaining({ resource: 'profiles', id: 'u1', liveMode: 'off' }),
    )
  })

  it('returns the saved company_id once loaded', () => {
    useGetIdentity.mockReturnValue({ data: { id: 'u1' } })
    useOne.mockReturnValue({
      result: { id: 'u1', company_id: 'b0000000-0000-0000-0000-000000000001' },
    })

    const { result } = renderHook(() => useUserCompany())
    expect(result.current).toEqual({
      isLoaded: true,
      companyId: 'b0000000-0000-0000-0000-000000000001',
    })
  })
})
