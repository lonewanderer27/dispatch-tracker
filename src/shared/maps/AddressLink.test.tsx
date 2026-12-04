import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AddressLink } from '@/shared/maps/AddressLink'

const ADDRESS = '12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA'

describe('AddressLink', () => {
  it('links the address to Google Maps in a new tab, safely', () => {
    render(<AddressLink address={ADDRESS} />)
    const link = screen.getByRole('link', { name: `Open ${ADDRESS} in Google Maps` })
    expect(link).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=12%20Maple%20Ridge%20Crescent%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('underlines the address all the time so it looks clickable', () => {
    render(<AddressLink address={ADDRESS} />)
    expect(screen.getByText(ADDRESS).tagName).toBe('U')
  })

  it('does not let the click reach a parent, such as a table row', async () => {
    const onParentClick = vi.fn()
    render(
      <div onClick={onParentClick}>
        <AddressLink address={ADDRESS} />
      </div>,
    )
    await userEvent.click(screen.getByRole('link'))
    expect(onParentClick).not.toHaveBeenCalled()
  })

  it.each([null, undefined, '', '   '])('shows No address, not a link, for %j', (address) => {
    render(<AddressLink address={address} />)
    expect(screen.getByText('No address')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('says what a click does when the address is hovered', async () => {
    const user = userEvent.setup()
    render(<AddressLink address={ADDRESS} />)
    await user.hover(screen.getByRole('link', { name: `Open ${ADDRESS} in Google Maps` }))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Click to view in Google Maps')
  })
})
