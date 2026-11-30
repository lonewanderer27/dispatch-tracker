import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import { describe, expect, it, vi } from 'vitest'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters } from '@/shared/search/searchFilters'

function WithForm({
  onFinish,
  filters,
}: {
  onFinish: (values: { q?: string }) => void
  filters?: ReturnType<typeof searchFilters>
}) {
  const [form] = Form.useForm()
  return <SearchBar formProps={{ form, onFinish }} filters={filters} placeholder="Search areas" />
}

describe('SearchBar', () => {
  it('submits the typed text under the name q when Enter is pressed', async () => {
    const onFinish = vi.fn()
    render(<SearchBar formProps={{ onFinish }} placeholder="Search areas" />)
    await userEvent.type(screen.getByRole('textbox', { name: 'Search areas' }), 'kitchen{enter}')
    await waitFor(() => {
      expect(onFinish).toHaveBeenCalledWith({ q: 'kitchen' })
    })
  })

  it('submits again when the box is emptied, without pressing Enter', async () => {
    const onFinish = vi.fn()
    render(<WithForm onFinish={onFinish} />)
    const box = screen.getByRole('textbox', { name: 'Search areas' })
    await userEvent.type(box, 'kitchen')
    await userEvent.clear(box)
    await waitFor(() => {
      expect(onFinish).toHaveBeenLastCalledWith({ q: '' })
    })
  })

  it('shows the searched words again when the filters are restored', async () => {
    const onFinish = vi.fn()
    const { rerender } = render(<WithForm onFinish={onFinish} />)
    const box = screen.getByRole('textbox', { name: 'Search areas' })
    expect(box).toHaveValue('')

    // What a reload does: the filters come back from the URL and the box has to show them.
    rerender(<WithForm onFinish={onFinish} filters={searchFilters('ann lee', ['name'])} />)

    await waitFor(() => {
      expect(box).toHaveValue('ann lee')
    })
  })
})
