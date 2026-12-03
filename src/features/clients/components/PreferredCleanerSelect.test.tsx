import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PreferredCleanerSelect } from '@/features/clients/components/PreferredCleanerSelect'

const useCompanyCleaners = vi.fn()

vi.mock('@/features/clients/hooks/useCompanyCleaners', () => ({
  useCompanyCleaners: (companyId: unknown) => useCompanyCleaners(companyId) as unknown,
}))

const amy = { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'Brown' }
const zed = { id: 'k2', first_name: 'Zed', middle_name: null, last_name: 'Adams' }
const outside = { id: 'k9', first_name: 'Out', middle_name: null, last_name: 'Side' }

describe('PreferredCleanerSelect', () => {
  it('is disabled until a company is chosen', () => {
    useCompanyCleaners.mockReturnValue({ cleaners: [], isLoaded: false })
    render(<PreferredCleanerSelect />)
    expect(screen.getByText('Choose a company first')).toBeInTheDocument()
    expect(useCompanyCleaners).toHaveBeenLastCalledWith(undefined)
  })

  it('offers the company cleaners, and keeps a chosen saved cleaner outside the company', () => {
    useCompanyCleaners.mockReturnValue({ cleaners: [amy, zed], isLoaded: true })
    render(
      <PreferredCleanerSelect
        companyId="co1"
        value={['k9']}
        keptCleaners={[outside]}
        onChange={() => undefined}
      />,
    )
    expect(useCompanyCleaners).toHaveBeenLastCalledWith('co1')
    expect(screen.getByText('Out Side')).toBeInTheDocument()
  })

  it('does not offer a saved cleaner outside the company once it is not chosen', () => {
    useCompanyCleaners.mockReturnValue({ cleaners: [amy], isLoaded: true })
    const { container } = render(
      <PreferredCleanerSelect companyId="co1" value={[]} keptCleaners={[outside]} />,
    )
    expect(container.textContent).not.toContain('Out Side')
  })
})
