import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProfileShow } from '@/features/profile/pages/ProfileShow'

const save = vi.fn()
const saveTheme = vi.fn()
const state = vi.hoisted(() => ({ isLoaded: true, timeZone: 'UTC', isSaving: false }))
const themeState = vi.hoisted(() => ({ preference: 'auto', isSaving: false }))

vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ ...state, save }),
}))
vi.mock('@/shared/theme/usePreferredTheme', () => ({
  usePreferredTheme: () => ({ ...themeState, isLoaded: state.isLoaded, save: saveTheme }),
}))
// CI runs in UTC; pin the device zone so the "use my device time zone" button is enabled there too.
vi.mock('@/shared/time-zone/timeZone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/time-zone/timeZone')>()),
  deviceTimeZone: () => 'Australia/Sydney',
}))

describe('ProfileShow', () => {
  beforeEach(() => {
    save.mockReset()
    saveTheme.mockReset()
    state.isLoaded = true
    state.timeZone = 'UTC'
    state.isSaving = false
    themeState.preference = 'auto'
    themeState.isSaving = false
  })

  it('shows the heading and the saved time zone', () => {
    render(<ProfileShow />)
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByText('Display preferences')).toBeInTheDocument()
    expect(screen.getByText('UTC')).toBeInTheDocument()
  })

  it('saves the device time zone when the button is pressed', async () => {
    render(<ProfileShow />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Use my device time zone (Australia/Sydney)' }),
    )
    expect(save).toHaveBeenCalledWith('Australia/Sydney')
  })

  it('shows the saved theme and saves a new one', async () => {
    themeState.preference = 'light'
    render(<ProfileShow />)
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()
    await userEvent.click(screen.getByText('Dark'))
    expect(saveTheme).toHaveBeenCalledWith('dark')
  })

  it('shows a loading placeholder instead of the pickers until the profile has loaded', () => {
    state.isLoaded = false
    render(<ProfileShow />)
    expect(screen.getByTestId('profile-loading')).toBeInTheDocument()
    expect(screen.queryByTestId('time-zone-select')).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Dark' })).not.toBeInTheDocument()
  })
})
