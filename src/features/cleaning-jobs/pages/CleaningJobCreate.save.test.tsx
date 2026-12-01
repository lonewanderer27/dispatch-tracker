import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'

const useSelect = vi.fn()
const createJob = vi.fn()
const navigate = vi.fn()
const useCreateCleaningJob = vi.fn()
const { messageSuccess, messageError } = vi.hoisted(() => ({
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

// The date picker is replaced by a plain input so the test can type a date; the message toasts come
// from App.useApp(), so the test checks what it is asked to show.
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
vi.mock('@/features/cleaning-jobs/hooks', () => ({
  useCreateCleaningJob: () => useCreateCleaningJob() as unknown,
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@/features/cleaning-jobs/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({
    timeZone: 'America/Edmonton',
    isLoaded: true,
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
}

beforeEach(() => {
  useSelect.mockImplementation((args: { resource: string }) => ({
    selectProps: { options: OPTIONS[args.resource] ?? [], showSearch: true },
  }))
  useCreateCleaningJob.mockReturnValue({ mutate: createJob, isPending: false })
})

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByLabelText(label))
  await userEvent.click(await screen.findByTitle(option))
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
  await userEvent.type(screen.getByLabelText('Estimated hours'), '3')
  await userEvent.type(screen.getByLabelText('Rate (CAD)'), '150')
}

const EXPECTED_PAYLOAD = {
  schedule: '2026-12-01T16:00:00.000Z',
  company_id: 'co1',
  cleaning_type_ids: ['ct1'],
  est_hours: 3,
  rate: 150,
  notes: null,
  cleaner_ids: [],
  client: { id: 'cl1' },
  contact: { id: 'k1' },
  property: { id: 'p1' },
}

describe('CleaningJobCreate: save', () => {
  it('keeps Save disabled until every required field is valid', async () => {
    render(<CleaningJobCreate />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
  })

  it('saves once with the form values as the payload, with no cleaners assigned', async () => {
    render(<CleaningJobCreate />)
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toEqual(EXPECTED_PAYLOAD)
  })

  it('starts one save for a double click', async () => {
    render(<CleaningJobCreate />)
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await userEvent.dblClick(screen.getByRole('button', { name: 'Save' }))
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
    render(<CleaningJobCreate />)
    await fillRequiredFields()
    await userEvent.click(screen.getByText('Zed Adams'))
    await userEvent.click(screen.getByRole('button', { name: /Add/ }))
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toEqual({ ...EXPECTED_PAYLOAD, cleaner_ids: ['z1'] })
  })

  it('shows a message and goes to the list after a successful save', async () => {
    render(<CleaningJobCreate />)
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })

    const options = createJob.mock.calls[0]?.[1] as { onSuccess: () => void }
    options.onSuccess()
    expect(messageSuccess).toHaveBeenCalledWith('Cleaning job created')
    expect(navigate).toHaveBeenCalledWith('/cleaning-jobs')
  })

  it('shows the error and stays on the form with its values when the save fails', async () => {
    render(<CleaningJobCreate />)
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })

    const options = createJob.mock.calls[0]?.[1] as { onError: (error: Error) => void }
    options.onError(new Error('Client does not belong to this company'))
    expect(messageError).toHaveBeenCalledWith('Client does not belong to this company')
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Estimated hours')).toHaveValue('3')
  })

  it('shows Save as loading while the save is running', () => {
    useCreateCleaningJob.mockReturnValue({ mutate: createJob, isPending: true })
    render(<CleaningJobCreate />)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('data-loading', 'true')
  })
})
