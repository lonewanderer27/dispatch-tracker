import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ClientPropertiesSection } from '@/features/clients/components/ClientPropertiesSection'
import type { ClientProperty } from '@/types/db'

const useClientProperties = vi.fn()
const createClientProperty = vi.fn()
const updateClientProperty = vi.fn()
const deleteClientProperty = vi.fn()
const invalidateQueries = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({
    invalidateQueries: (args: unknown) => invalidateQueries(args) as unknown,
  }),
}))
vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({ selectProps: { options: [{ value: 't1', label: 'House' }] } }),
}))
vi.mock('@/features/clients/hooks/useClientProperties', () => ({
  useClientProperties: (ids: unknown) => useClientProperties(ids) as unknown,
}))
vi.mock('@/features/clients/api/createClientProperty', () => ({
  createClientProperty: (...args: unknown[]) => createClientProperty(...args) as unknown,
}))
vi.mock('@/features/clients/api/updateClientProperty', () => ({
  updateClientProperty: (...args: unknown[]) => updateClientProperty(...args) as unknown,
}))
vi.mock('@/features/clients/api/deleteClientProperty', () => ({
  deleteClientProperty: (...args: unknown[]) => deleteClientProperty(...args) as unknown,
}))

function property(id: string, address: string): ClientProperty {
  return {
    id,
    client_id: 'c1',
    property_type_id: 't1',
    sqft: 1200,
    address_line_1: address,
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0N3',
    country_code: 'CA',
    parking_instructions: null,
    summary_address: `${address}, Edmonton, AB, T5J 0N3, CA`,
  }
}

const first = property('p-a', '1 A St')
const second = property('p-b', '2 B St')

function renderSection(url = '/clients/edit/c1') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ClientPropertiesSection clientId="c1" />
    </MemoryRouter>,
  )
}

function loaded(properties: ClientProperty[]) {
  useClientProperties.mockReturnValue({ properties, isLoaded: true, error: null })
}

describe('ClientPropertiesSection', () => {
  it('asks for the properties of this client', () => {
    loaded([first])
    renderSection()
    expect(useClientProperties).toHaveBeenCalledWith(['c1'])
  })

  it('selects the first property by default, with Update off', async () => {
    loaded([first, second])
    renderSection()
    await waitFor(() => {
      expect(screen.getByLabelText('Address line 1')).toHaveValue('1 A St')
    })
    expect(screen.getByRole('button', { name: 'Update' })).toBeDisabled()
  })

  it('selects the property named in the URL', async () => {
    loaded([first, second])
    renderSection('/clients/edit/c1?property=p-b')
    await waitFor(() => {
      expect(screen.getByLabelText('Address line 1')).toHaveValue('2 B St')
    })
  })

  it('turns Update on after a change, and sends the property id and the form values', async () => {
    updateClientProperty.mockResolvedValue('p-a')
    loaded([first, second])
    const user = userEvent.setup()
    renderSection()
    await waitFor(() => {
      expect(screen.getByLabelText('City')).toHaveValue('Edmonton')
    })
    const city = screen.getByLabelText('City')
    await user.clear(city)
    await user.type(city, 'Newtown')
    const update = screen.getByRole('button', { name: 'Update' })
    await waitFor(() => {
      expect(update).toBeEnabled()
    })
    await user.click(update)
    await waitFor(() => {
      expect(updateClientProperty).toHaveBeenCalledWith(
        { tag: 'client' },
        'p-a',
        expect.objectContaining({
          city: 'Newtown',
          addressLine1: '1 A St',
          propertyTypeId: 't1',
          countryCode: 'CA',
          sqft: 1200,
        }),
      )
    })
    await waitFor(() => {
      expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['client-properties'] })
    })
  })

  it('is in add mode for ?property=new, with Create property and Cancel instead of Update', async () => {
    loaded([first])
    renderSection('/clients/edit/c1?property=new')
    expect(await screen.findByRole('button', { name: 'Create property' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Address line 1')).toHaveValue('')
  })

  it('deletes the chosen property after a confirmation', async () => {
    deleteClientProperty.mockResolvedValue(undefined)
    loaded([first, second])
    const user = userEvent.setup()
    renderSection()
    await user.click(await screen.findByRole('button', { name: 'Delete property' }))
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => {
      expect(deleteClientProperty).toHaveBeenCalledWith({ tag: 'client' }, 'p-a')
    })
  })

  it('says so when the client has no properties, and still offers Add property', async () => {
    loaded([])
    renderSection()
    expect(await screen.findByText('This client has no properties yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add property' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Delete property' })).not.toBeInTheDocument()
  })

  it('shows the error when the properties cannot be loaded', () => {
    useClientProperties.mockReturnValue({
      properties: [],
      isLoaded: false,
      error: new Error('No access'),
    })
    renderSection()
    expect(screen.getByText('No access')).toBeInTheDocument()
  })
})
