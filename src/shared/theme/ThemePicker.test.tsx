import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ThemePicker } from '@/shared/theme/ThemePicker'

describe('ThemePicker', () => {
  it('offers Auto, Light and Dark and marks the saved one', () => {
    render(<ThemePicker value="light" saving={false} onChange={vi.fn()} />)
    expect(screen.getByRole('radio', { name: 'Auto' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Dark' })).not.toBeChecked()
  })

  it('reports the chosen preference', async () => {
    const onChange = vi.fn()
    render(<ThemePicker value="auto" saving={false} onChange={onChange} />)
    await userEvent.click(screen.getByText('Dark'))
    expect(onChange).toHaveBeenCalledWith('dark')
  })

  it('is disabled while saving', () => {
    render(<ThemePicker value="auto" saving onChange={vi.fn()} />)
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeDisabled()
  })
})
