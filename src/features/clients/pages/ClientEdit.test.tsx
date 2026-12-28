import { render, screen } from '@testing-library/react'
import { Form } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ClientEdit } from '@/features/clients/pages/ClientEdit'

const saveClient = vi.fn()
const invalidate = vi.fn()
const navigate = vi.fn()

const clientRecord = {
  id: 'c1',
  name: 'Xavier Ashby',
  company_id: 'co1',
  created_at: '2026-11-01T10:00:00+00:00',
}

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
vi.mock('@/features/clients/api/saveClient', () => ({
  saveClient: (...args: unknown[]) => saveClient(...args) as unknown,
}))
vi.mock('@/features/clients/hooks/useClientPreferredCleanerIds', () => ({
  useClientPreferredCleanerIds: () => ({ ids: [], cleaners: [], isLoaded: true }),
}))
vi.mock('@/features/clients/components/ClientContactsSection', () => ({
  ClientContactsSection: () => null,
}))
vi.mock('@/features/clients/components/ClientPropertiesSection', () => ({
  ClientPropertiesSection: () => null,
}))
vi.mock('@/features/clients/components/PreferredCleanerSelect', () => ({
  PreferredCleanerSelect: () => <div />,
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@refinedev/antd', () => {
  function useForm() {
    const [form] = Form.useForm()
    return {
      form,
      formProps: { form, initialValues: clientRecord },
      saveButtonProps: {
        onClick: () => {
          form.submit()
        },
      },
      query: { isLoading: false, data: { data: clientRecord } },
    }
  }
  function Edit({ children, saveButtonProps }: { children: ReactNode; saveButtonProps: object }) {
    return (
      <div>
        {children}
        <button type="button" {...saveButtonProps}>
          Save
        </button>
      </div>
    )
  }
  return {
    Edit,
    useForm,
    useSelect: () => ({ selectProps: { options: [{ label: 'The Tidy Team', value: 'co1' }] } }),
  }
})
vi.mock('react-router', () => ({
  useNavigate: () => navigate,
  useParams: () => ({ id: 'c1' }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  saveClient.mockResolvedValue('c1')
})

describe('ClientEdit', () => {
  it('shows the read-only Created date for the client', () => {
    render(<ClientEdit />)
    expect(screen.getByText(/Created/)).toBeInTheDocument()
    expect(screen.getByText('Nov 1, 2026')).toBeInTheDocument()
  })
})
