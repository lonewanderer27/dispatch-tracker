import { render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ClientContactsSection } from '@/features/clients/components/ClientContactsSection'
import type { Contact } from '@/types/db'

const useList = vi.fn()
const createContact = vi.fn()
const updateContact = vi.fn()
const deleteContact = vi.fn()
const invalidate = vi.fn()

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@refinedev/core', () => ({
  useList: (options: unknown) => useList(options) as unknown,
  useCreate: () => ({ mutateAsync: (args: unknown) => createContact(args) as unknown }),
  useUpdate: () => ({ mutateAsync: (args: unknown) => updateContact(args) as unknown }),
  useDelete: () => ({ mutateAsync: (args: unknown) => deleteContact(args) as unknown }),
  useInvalidate: () => (args: unknown) => invalidate(args) as unknown,
}))

const amy: Contact = {
  id: 'k1',
  client_id: 'c1',
  first_name: 'Amy',
  last_name: 'Adams',
  contact_no: '0400 000 001',
  messenger_link: null,
  whatsapp: null,
}

function load(contacts: Contact[]) {
  useList.mockReturnValue({
    result: { data: contacts },
    query: { isSuccess: true, error: null },
  })
}

function renderAt(url: string) {
  return render(
    <App>
      <MemoryRouter initialEntries={[url]}>
        <ClientContactsSection clientId="c1" />
      </MemoryRouter>
    </App>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  createContact.mockResolvedValue({ data: { id: 'k9' } })
  updateContact.mockResolvedValue({ data: amy })
  deleteContact.mockResolvedValue({ data: amy })
})

describe('ClientContactsSection', () => {
  it('asks for the contacts of the client', () => {
    load([])
    renderAt('/')
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'contacts',
        filters: [{ field: 'client_id', operator: 'eq', value: 'c1' }],
      }),
    )
  })

  it('says so when the client has no contacts', () => {
    load([])
    renderAt('/')
    expect(screen.getByText('This client has no contacts yet.')).toBeInTheDocument()
  })

  it('fills the form with the first contact, and Update waits for a change', async () => {
    load([amy])
    renderAt('/')
    await waitFor(() => {
      expect(screen.getByLabelText(/First name/)).toHaveValue('Amy')
    })
    expect(screen.getByLabelText(/Contact number/)).toHaveValue('0400 000 001')
    const update = screen.getByRole('button', { name: 'Update' })
    expect(update).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/Last name/), 'on')
    expect(update).toBeEnabled()
    await userEvent.click(update)
    await waitFor(() => {
      expect(updateContact).toHaveBeenCalledWith(
        expect.objectContaining({
          resource: 'contacts',
          id: 'k1',
          values: {
            first_name: 'Amy',
            last_name: 'Adamson',
            contact_no: '0400 000 001',
            messenger_link: null,
            whatsapp: null,
          },
        }),
      )
    })
  })

  it('adds a contact for this client', async () => {
    load([])
    renderAt('/?contact=new')
    await userEvent.type(screen.getByLabelText(/First name/), 'Bo')
    await userEvent.type(screen.getByLabelText(/Last name/), 'Lee')
    await userEvent.type(screen.getByLabelText(/Contact number/), '0412')
    await userEvent.click(screen.getByRole('button', { name: 'Create contact' }))
    await waitFor(() => {
      expect(createContact).toHaveBeenCalledWith(
        expect.objectContaining({
          resource: 'contacts',
          values: {
            first_name: 'Bo',
            last_name: 'Lee',
            contact_no: '0412',
            messenger_link: null,
            whatsapp: null,
            client_id: 'c1',
          },
        }),
      )
    })
  })

  it('deletes the chosen contact after a confirmation', async () => {
    load([amy])
    renderAt('/')
    await userEvent.click(screen.getByRole('button', { name: 'Delete contact' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => {
      expect(deleteContact).toHaveBeenCalledWith(
        expect.objectContaining({ resource: 'contacts', id: 'k1' }),
      )
    })
  })
})
