import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfigProvider } from 'antd'
import type { Dayjs } from 'dayjs'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { JobSaveError } from '@/features/cleaning-jobs/utils/jobSaveError'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'

const useSelect = vi.fn()
const createJob = vi.fn()
const navigate = vi.fn()
const useCreateCleaningJob = vi.fn()
const { messageSuccess, messageError } = vi.hoisted(() => ({
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))
// Whether the saved time zone has loaded; a test turns it off to check Save waits for it.
const zone = vi.hoisted(() => ({ loaded: true }))

// The date picker is replaced by a plain input so the test can type a date; the message toasts come
// from App.useApp(), so the test checks what it is asked to show.
vi.mock('@/features/cleaning-jobs/components/PreferredStar', () => ({
  PreferredStar: ({ preferred }: { preferred: boolean }) =>
    preferred ? <span aria-label="Preferred cleaner" /> : null,
}))

vi.mock('@/features/cleaning-jobs/hooks/useCleanersHours', () => ({
  useCleanersHours: () => ({ data: undefined, isLoading: false }),
}))

vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({ id, onChange }: { id?: string; onChange?: (value: Dayjs) => void }) => (
      <input
        id={id}
        onChange={(event) => {
          onChange?.(dayjs(event.target.value))
        }}
      />
    ),
    App: {
      ...antd.App,
      useApp: () => ({ message: { success: messageSuccess, error: messageError } }),
    },
  }
})
vi.mock('@refinedev/antd', () => ({
  Create: ({
    children,
    saveButtonProps,
  }: {
    children: ReactNode
    saveButtonProps: { onClick: () => void; disabled?: boolean; loading?: boolean }
  }) => (
    <div>
      {children}
      <button
        onClick={saveButtonProps.onClick}
        disabled={saveButtonProps.disabled}
        data-loading={String(saveButtonProps.loading)}
      >
        Save
      </button>
    </div>
  ),
  useSelect: (args: unknown) => useSelect(args) as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useList: () => ({
    query: { isLoading: false },
    result: {
      data: [
        {
          cleaner_id: 'z1',
          cleaners: { id: 'z1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
        },
      ],
    },
  }),
  // The client, contact and property selects read their records through useInfiniteList.
  useInfiniteList: ({ resource }: { resource: string }) => {
    const records: Record<string, object[]> = {
      clients: [{ id: 'cl1', name: 'Xavier Ashby' }],
      contacts: [{ id: 'k1', first_name: 'Pat', last_name: 'Lee', contact_no: '780-555-0100' }],
      properties: [
        {
          id: 'p1',
          address_line_1: '12 Maple Ridge Crescent',
          address_line_2: null,
          city: 'Edmonton',
          province_state: 'AB',
        },
      ],
    }
    return {
      query: {
        data: { pages: [{ data: records[resource] ?? [] }] },
        hasNextPage: false,
        isFetchingNextPage: false,
        isFetching: false,
        fetchNextPage: vi.fn(),
      },
    }
  },
}))
vi.mock('@/features/cleaning-jobs/hooks/useCreateCleaningJob', () => ({
  useCreateCleaningJob: () => useCreateCleaningJob() as unknown,
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({
    timeZone: 'America/Denver',
    isLoaded: zone.loaded,
    save: vi.fn(),
    isSaving: false,
  }),
}))

const OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [{ label: 'The Tidy Team', value: 'co1' }],
  cleaning_types: [{ label: 'Deep', value: 'ct1' }],
  clients: [{ label: 'Xavier Ashby', value: 'cl1' }],
  contacts: [{ label: 'Pat Lee', value: 'k1' }],
  properties: [{ label: '12 Maple Ridge Crescent, Edmonton, AB', value: 'p1' }],
  property_types: [{ label: 'House', value: 'pt1' }],
  recurring_types: [{ label: 'Weekly', value: 'rt-weekly' }],
}

let user: ReturnType<typeof userEvent.setup>

beforeEach(() => {
  user = userEvent.setup({ delay: null })
  useSelect.mockImplementation((args: { resource: string }) => ({
    selectProps: { options: OPTIONS[args.resource] ?? [], showSearch: true },
  }))
  useCreateCleaningJob.mockReturnValue({ mutate: createJob, isPending: false })
  zone.loaded = true
})

function renderCreate() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <CleaningJobCreate />
    </ConfigProvider>,
  )
}

async function choose(label: string, option: string) {
  await user.click(screen.getByLabelText(label))
  await user.click(await screen.findByTitle(option, {}, { timeout: 4000 }))
}

async function fillRequiredFields() {
  fireEvent.change(screen.getByLabelText('Date and time'), {
    target: { value: '2026-12-01T09:00' },
  })
  await choose('Company', 'The Tidy Team')
  await choose('Cleaning type', 'Deep')
  await choose('Client', 'Xavier Ashby')
  await vi.waitFor(() => {
    expect(screen.getByLabelText('Contact')).toBeEnabled()
  })
  await choose('Contact', 'Pat Lee · 780-555-0100')
  await choose('Property', '12 Maple Ridge Crescent, Edmonton, AB')
  await user.type(screen.getByLabelText('Estimated hours'), '3')
  await user.type(screen.getByLabelText('Rate (CAD)'), '150')
}

/** The date, company, cleaning type, hours and rate, but no client. */
async function fillBasics() {
  fireEvent.change(screen.getByLabelText('Date and time'), {
    target: { value: '2026-12-01T09:00' },
  })
  await choose('Company', 'The Tidy Team')
  await choose('Cleaning type', 'Deep')
  await user.type(screen.getByLabelText('Estimated hours'), '3')
  await user.type(screen.getByLabelText('Rate (CAD)'), '150')
}

const EXPECTED_PAYLOAD = {
  schedule: '2026-12-01T16:00:00.000Z',
  company_id: 'co1',
  cleaning_type_ids: ['ct1'],
  est_hours: 3,
  rate: 150,
  notes: null,
  pets: null,
  cleaner_ids: [],
  client: { id: 'cl1' },
  contact: { id: 'k1' },
  property: { id: 'p1' },
}

describe('CleaningJobCreate: save', () => {
  it('keeps Save disabled until every required field is valid', async () => {
    renderCreate()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
  })

  it('saves once with the form values as the payload, with no cleaners assigned', async () => {
    renderCreate()
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toEqual(EXPECTED_PAYLOAD)
  })

  it('starts one save for a double click', async () => {
    renderCreate()
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.dblClick(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    // Give a second submit time to arrive before checking the count again.
    await new Promise((resolve) => {
      setTimeout(resolve, 300)
    })
    expect(createJob).toHaveBeenCalledTimes(1)
  })

  it('sends the assigned cleaners', async () => {
    renderCreate()
    await fillRequiredFields()
    await user.click(screen.getByText('Zed Adams'))
    await user.click(screen.getByRole('button', { name: /Add/ }))
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toEqual({ ...EXPECTED_PAYLOAD, cleaner_ids: ['z1'] })
  })

  it('shows a message and goes to the list after a successful save', async () => {
    renderCreate()
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })

    const options = createJob.mock.calls[0]?.[1] as { onSuccess: () => void }
    options.onSuccess()
    expect(messageSuccess).toHaveBeenCalledWith('Cleaning job created')
    expect(navigate).toHaveBeenCalledWith('/cleaning-jobs')
  })

  it('shows the error and stays on the form with its values when the save fails', async () => {
    renderCreate()
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })

    const options = createJob.mock.calls[0]?.[1] as { onError: (error: Error) => void }
    options.onError(new JobSaveError('Client does not belong to this company', '23503'))
    expect(messageError).toHaveBeenCalledWith('Client does not belong to this company')
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Estimated hours')).toHaveValue('3')
  })

  it('says why Save is off, and stops saying it once the form is valid', async () => {
    renderCreate()
    expect(screen.getByRole('status')).toHaveTextContent('Fill in the required fields to save.')
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('keeps Save off until the time zone has loaded', async () => {
    zone.loaded = false
    renderCreate()
    await fillRequiredFields()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    zone.loaded = true
    // Any edit re-renders the page, which reads the time zone again.
    await user.type(screen.getByLabelText('Notes'), 'x')
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
  })

  it('lets the user save again after a failed save', async () => {
    renderCreate()
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })

    const options = createJob.mock.calls[0]?.[1] as {
      onError: (error: Error) => void
      onSettled: () => void
    }
    options.onError(new JobSaveError('Client does not belong to this company', '23503'))
    options.onSettled()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(2)
    })
  })

  it('saves a new client with its contact and property', async () => {
    renderCreate()
    await fillBasics()
    await user.type(screen.getByLabelText('Client'), 'Mary Ann Smith')
    await user.click(await screen.findByRole('button', { name: /New client/ }))
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Mary Ann' } })
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Smith' } })
    fireEvent.change(screen.getByLabelText('Contact number'), {
      target: { value: '780-555-0166' },
    })
    await choose('Property type', 'House')
    await user.type(screen.getByLabelText('Square feet'), '1200')
    fireEvent.change(screen.getByLabelText('Address line 1'), { target: { value: '9 New St' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Edmonton' } })
    fireEvent.change(screen.getByLabelText('Province / state'), { target: { value: 'AB' } })
    fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: 'T5J 0N3' } })
    fireEvent.change(screen.getByLabelText('Country code'), { target: { value: 'ca' } })
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toEqual({
      schedule: '2026-12-01T16:00:00.000Z',
      company_id: 'co1',
      cleaning_type_ids: ['ct1'],
      est_hours: 3,
      rate: 150,
      notes: null,
      pets: null,
      cleaner_ids: [],
      client: { name: 'Mary Ann Smith' },
      contact: { first_name: 'Mary Ann', last_name: 'Smith', contact_no: '780-555-0166' },
      property: {
        property_type_id: 'pt1',
        sqft: 1200,
        address_line_1: '9 New St',
        address_line_2: null,
        city: 'Edmonton',
        province_state: 'AB',
        postal_code: 'T5J 0N3',
        country_code: 'CA',
        parking_instructions: null,
      },
    })
  })

  it('saves a new contact and a new property under the existing client', async () => {
    renderCreate()
    await fillBasics()
    await choose('Client', 'Xavier Ashby')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeEnabled()
    })
    await user.click(screen.getByLabelText('Contact'))
    await user.click(await screen.findByRole('button', { name: /New contact/ }))
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Nia' } })
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Fox' } })
    fireEvent.change(screen.getByLabelText('Contact number'), {
      target: { value: '780-555-0177' },
    })
    await user.click(screen.getByLabelText('Property'))
    await user.click(await screen.findByRole('button', { name: /New property/ }))
    await choose('Property type', 'House')
    await user.type(screen.getByLabelText('Square feet'), '900')
    fireEvent.change(screen.getByLabelText('Address line 1'), { target: { value: '44 Side St' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Edmonton' } })
    fireEvent.change(screen.getByLabelText('Province / state'), { target: { value: 'AB' } })
    fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: 'T5J 0N3' } })
    fireEvent.change(screen.getByLabelText('Country code'), { target: { value: 'CA' } })
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toEqual({
      schedule: '2026-12-01T16:00:00.000Z',
      company_id: 'co1',
      cleaning_type_ids: ['ct1'],
      est_hours: 3,
      rate: 150,
      notes: null,
      pets: null,
      cleaner_ids: [],
      client: { id: 'cl1' },
      contact: {
        first_name: 'Nia',
        last_name: 'Fox',
        contact_no: '780-555-0177',
        messenger_link: null,
        whatsapp: null,
      },
      property: {
        property_type_id: 'pt1',
        sqft: 900,
        address_line_1: '44 Side St',
        address_line_2: null,
        city: 'Edmonton',
        province_state: 'AB',
        postal_code: 'T5J 0N3',
        country_code: 'CA',
        parking_instructions: null,
      },
    })
  })

  it('saves a new property without square feet', async () => {
    renderCreate()
    await fillBasics()
    await choose('Client', 'Xavier Ashby')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeEnabled()
    })
    await choose('Contact', 'Pat Lee · 780-555-0100')
    await user.click(screen.getByLabelText('Property'))
    await user.click(await screen.findByRole('button', { name: /New property/ }))
    await choose('Property type', 'House')
    fireEvent.change(screen.getByLabelText('Address line 1'), { target: { value: '45 Side St' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Edmonton' } })
    fireEvent.change(screen.getByLabelText('Province / state'), { target: { value: 'AB' } })
    fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: 'T5J 0N3' } })
    fireEvent.change(screen.getByLabelText('Country code'), { target: { value: 'CA' } })
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toMatchObject({
      property: {
        property_type_id: 'pt1',
        sqft: null,
        address_line_1: '45 Side St',
      },
    })
  })

  it('sends the pets typed in the Pets field', async () => {
    renderCreate()
    await fillRequiredFields()
    fireEvent.change(screen.getByLabelText('Pets'), { target: { value: 'Two dogs' } })
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toEqual({ ...EXPECTED_PAYLOAD, pets: 'Two dogs' })
  })

  it('shows Save as loading while the save is running', () => {
    useCreateCleaningJob.mockReturnValue({ mutate: createJob, isPending: true })
    renderCreate()
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('data-loading', 'true')
  })

  it('sends recurring_type_id when a recurring type is chosen', async () => {
    renderCreate()
    await fillRequiredFields()
    await choose('Recurring', 'Weekly')
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toEqual({
      ...EXPECTED_PAYLOAD,
      recurring_type_id: 'rt-weekly',
      effective_from: null,
      effective_to: null,
    })
  })
})
