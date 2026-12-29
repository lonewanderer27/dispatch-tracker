import { render, screen } from '@testing-library/react'
import { Suspense, type ReactNode } from 'react'
import { MemoryRouter, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clientsFeature } from '@/features/clients/routes'

const access = vi.hoisted(() => ({ allowed: true, calls: [] as unknown[] }))

vi.mock('@refinedev/core', () => ({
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
vi.mock('@/features/clients/pages/ClientList', () => ({
  ClientList: () => <h1>Clients list</h1>,
}))
vi.mock('@/features/clients/pages/ClientCreate', () => ({
  ClientCreate: () => <h1>Create client form</h1>,
}))
vi.mock('@/features/clients/pages/ClientEdit', () => ({
  ClientEdit: () => <h1>Edit client form</h1>,
}))
vi.mock('@/features/clients/pages/ClientShow', () => ({
  ClientShow: () => <h1>Client page</h1>,
}))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Suspense fallback={null}>
        <Routes>{clientsFeature.routes}</Routes>
      </Suspense>
    </MemoryRouter>,
  )
}

describe('clients routes', () => {
  beforeEach(() => {
    access.allowed = true
    access.calls = []
  })

  it('declares the resource and its list, create, edit and show paths', () => {
    expect(clientsFeature.resource).toMatchObject({
      name: 'clients',
      list: '/clients',
      create: '/clients/create',
      edit: '/clients/edit/:id',
      show: '/clients/show/:id',
      meta: { label: 'Clients' },
    })
  })

  it('opens the list, create, edit and show routes when permitted', async () => {
    const cases: [string, string][] = [
      ['/clients', 'Clients list'],
      ['/clients/create', 'Create client form'],
      ['/clients/edit/c1', 'Edit client form'],
      ['/clients/show/c1', 'Client page'],
    ]
    for (const [path, heading] of cases) {
      const { unmount } = renderAt(path)
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
      unmount()
    }
    expect(access.calls).toContainEqual({ resource: 'clients', action: 'create' })
    expect(access.calls).toContainEqual({ resource: 'clients', action: 'edit' })
  })

  it('redirects unauthorized visitors from create and edit back to the list', async () => {
    access.allowed = false
    for (const path of ['/clients/create', '/clients/edit/c1']) {
      const { unmount } = renderAt(path)
      expect(await screen.findByRole('heading', { name: 'Clients list' })).toBeInTheDocument()
      unmount()
    }
  })
})
