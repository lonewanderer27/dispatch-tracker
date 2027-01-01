import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

const useGetIdentity = vi.fn()
const invalidateAuthStore = vi.fn()
const useUpdate = vi.fn()
const mutate = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
  useInvalidateAuthStore: () => invalidateAuthStore,
  useUpdate: () => useUpdate() as unknown,
}))

beforeEach(() => {
  vi.clearAllMocks()
  useGetIdentity.mockReturnValue({
    data: { id: 'u1', preferredTimeZone: 'Australia/Sydney' },
  })
  useUpdate.mockReturnValue({ mutate, mutation: { isPending: false } })
})

describe('usePreferredTimeZone', () => {
  it('returns the saved zone once the identity has loaded', () => {
    const { result } = renderHook(() => usePreferredTimeZone())
    expect(result.current.timeZone).toBe('Australia/Sydney')
    expect(result.current.isLoaded).toBe(true)
  })

  it('falls back to Edmonton and reports not loaded before the identity arrives', () => {
    useGetIdentity.mockReturnValue({ data: undefined })
    const { result } = renderHook(() => usePreferredTimeZone())
    expect(result.current.timeZone).toBe('America/Edmonton')
    expect(result.current.isLoaded).toBe(false)
  })

  it('saves the new zone on the signed-in user profile and refreshes auth identity', () => {
    const { result } = renderHook(() => usePreferredTimeZone())
    result.current.save('UTC')
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'profiles',
        id: 'u1',
        values: { preferred_time_zone: 'UTC' },
      }),
      expect.objectContaining({ onSuccess: expect.any(Function) as unknown }),
    )
    const callbacks = mutate.mock.calls[0]?.[1] as { onSuccess?: () => void }
    callbacks.onSuccess?.()
    expect(invalidateAuthStore).toHaveBeenCalledTimes(1)
  })

  it('does not save before the user is known', () => {
    useGetIdentity.mockReturnValue({ data: undefined })
    const { result } = renderHook(() => usePreferredTimeZone())
    result.current.save('UTC')
    expect(mutate).not.toHaveBeenCalled()
  })

  it('reports saving while the update is running', () => {
    useUpdate.mockReturnValue({ mutate, mutation: { isPending: true } })
    const { result } = renderHook(() => usePreferredTimeZone())
    expect(result.current.isSaving).toBe(true)
  })
})
