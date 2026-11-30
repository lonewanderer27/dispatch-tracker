import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import { describe, expect, it, vi } from 'vitest'
import { SearchBar } from '@/shared/search/SearchBar'

function WithForm({ onFinish }: { onFinish: (values: { q?: string }) => void }) {
  const [form] = Form.useForm()
  return <SearchBar formProps={{ form, onFinish }} placeholder="Search areas" />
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
})
