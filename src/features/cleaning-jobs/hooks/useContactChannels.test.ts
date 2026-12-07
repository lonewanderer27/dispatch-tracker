import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useContactChannels } from '@/features/cleaning-jobs/hooks/useContactChannels'

const useList = vi.fn()

vi.mock('@refinedev/core', () => ({
  useList: (args: unknown) => useList(args) as unknown,
}))

beforeEach(() => {
  useList.mockReset()
  useList.mockReturnValue({ result: { data: [] } })
})

describe('useContactChannels', () => {
  it('loads nothing and returns undefined until a contact is chosen', () => {
    const { result } = renderHook(() => useContactChannels(undefined))
    expect(result.current).toBeUndefined()
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({ filters: [], queryOptions: { enabled: false } }),
    )
  })

  it('asks for the chosen contact only', () => {
    renderHook(() => useContactChannels('k1'))
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'contacts',
        filters: [{ field: 'id', operator: 'eq', value: 'k1' }],
        queryOptions: { enabled: true },
      }),
    )
  })

  it('returns the channels of the matching contact', () => {
    useList.mockReturnValue({
      result: {
        data: [{ id: 'k1', messenger_link: 'https://m.me/ada', whatsapp: '+61 400 000 000' }],
      },
    })
    const { result } = renderHook(() => useContactChannels('k1'))
    expect(result.current).toEqual({
      id: 'k1',
      messenger_link: 'https://m.me/ada',
      whatsapp: '+61 400 000 000',
    })
  })

  it('returns undefined when no loaded row is the chosen contact', () => {
    useList.mockReturnValue({
      result: { data: [{ id: 'other', messenger_link: 'x', whatsapp: 'y' }] },
    })
    const { result } = renderHook(() => useContactChannels('k1'))
    expect(result.current).toBeUndefined()
  })
})
