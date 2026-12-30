import { act, renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useClientInvoiceModal } from '@/features/clients/hooks/useClientInvoiceModal'

const fetchDoneJobsForClient = vi.fn()
const fetchInvoicesForCleaningJobs = vi.fn()
const checkAndProceed = vi.fn()
const messageError = vi.fn()
const accessMock = vi.hoisted(() => ({ canCreateInvoice: true }))

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: accessMock.canCreateInvoice } }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
vi.mock('@/shared/invoice-prefill/useJobInvoicePrefillOptions', () => ({
  useJobInvoicePrefillOptions: () => ({
    isLoaded: true,
    userCompanyId: 'b0000000-0000-0000-0000-000000000001',
    worksForCompanyIds: [],
  }),
}))
vi.mock('@/shared/invoice-check/useInvoiceCreationCheck', () => ({
  useInvoiceCreationCheck: () => ({
    isChecking: false,
    checkingJobIds: [],
    checkAndProceed,
    modalProps: { invoices: null, onClose: vi.fn() },
  }),
}))
vi.mock('@/features/clients/api/fetchDoneJobsForClient', () => ({
  fetchDoneJobsForClient: (...args: unknown[]) => fetchDoneJobsForClient(...args) as unknown,
}))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: (...args: unknown[]) =>
    fetchInvoicesForCleaningJobs(...args) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) } }
})

const CLIENT_ID = 'e1000000-0000-0000-0000-000000000004'
const CO_ID = 'a1b2c3d4-0000-4000-8000-0000000000c1'
const JOB_ID = 'e3000000-0000-0000-0000-000000000001'

function PathSpy() {
  const loc = useLocation()
  return <div data-testid="path">{`${loc.pathname}${loc.search}`}</div>
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter initialEntries={['/clients']}>
      <PathSpy />
      {children}
    </MemoryRouter>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  accessMock.canCreateInvoice = true
})

describe('useClientInvoiceModal', () => {
  it('navigates directly to blank invoice creation when the client has no Done jobs', async () => {
    fetchDoneJobsForClient.mockResolvedValue([])
    const { result } = renderHook(() => useClientInvoiceModal(), { wrapper })
    await act(async () => {
      await result.current.startForClient({ id: CLIENT_ID, name: 'Xavier', company_id: CO_ID })
    })
    expect(screen.getByTestId('path')).toHaveTextContent(
      `/invoices/create?issuer=b0000000-0000-0000-0000-000000000001&client=${CLIENT_ID}`,
    )
    expect(result.current.doneJobsModalProps.open).toBe(false)
  })

  it('opens the Done jobs picker when the client has Done jobs', async () => {
    fetchDoneJobsForClient.mockResolvedValue([
      {
        id: JOB_ID,
        company_id: CO_ID,
        client_id: CLIENT_ID,
        description: 'Clean',
        total_rate: 120,
        schedule: '2026-12-01T09:00:00+00:00',
        cleaning_types: [],
      },
    ])
    fetchInvoicesForCleaningJobs.mockResolvedValue([])
    const { result } = renderHook(() => useClientInvoiceModal(), { wrapper })
    await act(async () => {
      await result.current.startForClient({ id: CLIENT_ID, name: 'Xavier', company_id: CO_ID })
    })
    expect(result.current.doneJobsModalProps.open).toBe(true)
    expect(result.current.doneJobsModalProps.clientName).toBe('Xavier')
    expect(result.current.doneJobsModalProps.jobs).toHaveLength(1)
  })

  it('reports an error when loading Done jobs fails', async () => {
    fetchDoneJobsForClient.mockRejectedValue(new Error('Network down'))
    const { result } = renderHook(() => useClientInvoiceModal(), { wrapper })
    await act(async () => {
      await result.current.startForClient({ id: CLIENT_ID, name: 'Xavier', company_id: CO_ID })
    })
    expect(messageError).toHaveBeenCalledWith('Network down')
  })
})
