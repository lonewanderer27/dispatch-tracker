import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerAssignment } from '@/features/cleaning-jobs/components/CleanerAssignment'

const useList = vi.fn()

vi.mock('@refinedev/core', () => ({ useList: (args: unknown) => useList(args) as unknown }))

// Zed Adams is listed before Amy Brown, to check the list is sorted by first name.
beforeEach(() => {
  useList.mockReturnValue({
    query: { isLoading: false },
    result: {
      data: [
        {
          cleaner_id: 'k2',
          cleaners: { id: 'k2', first_name: 'Amy', middle_name: 'Lee', last_name: 'Brown' },
        },
        {
          cleaner_id: 'k1',
          cleaners: { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
        },
      ],
    },
  })
})

function Harness({
  initial = [],
  onChange,
}: {
  initial?: string[]
  onChange: (value: string[]) => void
}) {
  const [value, setValue] = useState<string[]>(initial)
  return (
    <CleanerAssignment
      companyId="co1"
      value={value}
      onChange={(next) => {
        setValue(next)
        onChange(next)
      }}
    />
  )
}

describe('CleanerAssignment', () => {
  it("asks for the chosen company's cleaners", () => {
    render(<CleanerAssignment companyId="co1" />)
    expect(useList).toHaveBeenCalledWith({
      resource: 'company_cleaners',
      pagination: { mode: 'off' },
      filters: [{ field: 'company_id', operator: 'eq', value: 'co1' }],
      meta: { select: 'cleaner_id, cleaners(id, first_name, middle_name, last_name)' },
      queryOptions: { enabled: true },
    })
  })

  it('loads nobody and says to choose a company first when no company is chosen', () => {
    render(<CleanerAssignment />)
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({ filters: [], queryOptions: { enabled: false } }),
    )
    expect(screen.getByText('Choose a company first')).toBeInTheDocument()
    expect(screen.queryByText('Zed Adams')).not.toBeInTheDocument()
  })

  it('shows two lists, each cleaner by full name sorted by first name, and says when nobody is assigned', () => {
    render(<CleanerAssignment companyId="co1" />)
    expect(screen.getByText('Available')).toBeInTheDocument()
    expect(screen.getByText('Assigned')).toBeInTheDocument()
    expect(screen.getAllByText(/Adams|Brown/).map((item) => item.textContent)).toEqual([
      'Amy Lee Brown',
      'Zed Adams',
    ])
    expect(screen.getByText('No cleaners assigned yet')).toBeInTheDocument()
  })

  it('skips a link whose cleaner is not readable', () => {
    useList.mockReturnValue({
      query: { isLoading: false },
      result: {
        data: [
          { cleaner_id: 'k9', cleaners: null },
          {
            cleaner_id: 'k1',
            cleaners: { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
          },
        ],
      },
    })
    render(<CleanerAssignment companyId="co1" />)
    expect(screen.getByText('Zed Adams')).toBeInTheDocument()
  })

  it('narrows the available list by name', async () => {
    render(<CleanerAssignment companyId="co1" />)
    const [availableSearch] = screen.getAllByPlaceholderText('Search cleaners')
    if (!availableSearch) throw new Error('Available search box not found')
    await userEvent.type(availableSearch, 'amy')
    expect(screen.getByText('Amy Lee Brown')).toBeInTheDocument()
    expect(screen.queryByText('Zed Adams')).not.toBeInTheDocument()
  })

  it('moves a cleaner to Assigned and reports the ids', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await userEvent.click(screen.getByText('Zed Adams'))
    await userEvent.click(screen.getByRole('button', { name: /Add/ }))
    expect(onChange).toHaveBeenLastCalledWith(['k1'])
    // Zed left the Available list, so the name shows once, in the Assigned list.
    expect(screen.getAllByText('Zed Adams')).toHaveLength(1)
    expect(screen.queryByText('No cleaners assigned yet')).not.toBeInTheDocument()
  })

  it('moves a cleaner back to Available', async () => {
    const onChange = vi.fn()
    render(<Harness initial={['k1']} onChange={onChange} />)
    await userEvent.click(screen.getByText('Zed Adams'))
    await userEvent.click(screen.getByRole('button', { name: /Remove/ }))
    expect(onChange).toHaveBeenLastCalledWith([])
    expect(screen.getByText('No cleaners assigned yet')).toBeInTheDocument()
  })
})
