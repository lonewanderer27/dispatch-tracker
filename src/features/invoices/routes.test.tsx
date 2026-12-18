import { render, screen } from '@testing-library/react'
import { Suspense, type ReactNode } from 'react'
import { MemoryRouter, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoicesFeature } from '@/features/invoices/routes'

// Whether the signed-in user may change invoices, set per test.
const access = vi.hoisted(() => ({ allowed: false, calls: [] as unknown[] }))

vi.mock('@refinedev/core', () => ({
  // Stands in for Refine's CanAccess: shows the children when access is allowed, else the fallback.
  CanAccess: (props: {
    resource?: string
    action?: string
    children: ReactNode
    fallback: ReactNode
  }) => {
    access.calls.push({ resource: props.resource, action: props.action })
    return access.allowed ? props.children : props.fallback
  },
}))
// The pages reach the Supabase client; this suite only checks routing.
vi.mock('@/features/invoices/pages/InvoiceList', () => ({
  InvoiceList: () => <h1>Invoices list</h1>,
}))
vi.mock('@/features/invoices/pages/InvoiceCreate', () => ({
  InvoiceCreate: () => <h1>Create invoice form</h1>,
}))
vi.mock('@/features/invoices/pages/InvoiceEdit', () => ({
  InvoiceEdit: () => <h1>Edit invoice form</h1>,
}))
vi.mock('@/features/invoices/pages/InvoiceShow', () => ({
  InvoiceShow: () => <h1>Invoice page</h1>,
}))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Suspense fallback={null}>
        <Routes>{invoicesFeature.routes}</Routes>
      </Suspense>
    </MemoryRouter>,
  )
}

describe('invoices routes', () => {
  beforeEach(() => {
    access.calls = []
  })

  it('names the resource and its pages for the sidebar and the buttons', () => {
    expect(invoicesFeature.resource).toMatchObject({
      name: 'invoices',
      list: '/invoices',
      create: '/invoices/create',
      edit: '/invoices/edit/:id',
      show: '/invoices/show/:id',
      meta: { label: 'Invoices' },
    })
  })

  it('shows the create form to someone who may create invoices', async () => {
    access.allowed = true
    renderAt('/invoices/create')
    expect(access.calls).toContainEqual({ resource: 'invoices', action: 'create' })
    expect(await screen.findByRole('heading', { name: 'Create invoice form' })).toBeInTheDocument()
  })

  it('sends someone who may not create invoices back to the list', async () => {
    access.allowed = false
    renderAt('/invoices/create')
    expect(await screen.findByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Create invoice form' })).toBeNull()
  })

  it('shows the edit form to someone who may edit invoices, and the list to anyone else', async () => {
    access.allowed = true
    const { unmount } = renderAt('/invoices/edit/i1')
    expect(access.calls).toContainEqual({ resource: 'invoices', action: 'edit' })
    expect(await screen.findByRole('heading', { name: 'Edit invoice form' })).toBeInTheDocument()
    unmount()
    access.allowed = false
    renderAt('/invoices/edit/i1')
    expect(await screen.findByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
  })

  it('shows one invoice to anyone, a User included', async () => {
    access.allowed = false
    renderAt('/invoices/show/i1')
    expect(await screen.findByRole('heading', { name: 'Invoice page' })).toBeInTheDocument()
  })

  it('opens the list to everyone', async () => {
    access.allowed = false
    renderAt('/invoices')
    expect(await screen.findByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
  })
})
