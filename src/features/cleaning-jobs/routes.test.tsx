import { render, screen } from '@testing-library/react'
import { Suspense, type ReactNode } from 'react'
import { MemoryRouter, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleaningJobsFeature } from '@/features/cleaning-jobs/routes'

// Whether the signed-in user may create a cleaning job, set per test.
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
vi.mock('@/features/cleaning-jobs/pages/CleaningJobList', () => ({
  CleaningJobList: () => <h1>Cleaning Jobs list</h1>,
}))
vi.mock('@/features/cleaning-jobs/pages/CleaningJobCreate', () => ({
  CleaningJobCreate: () => <h1>Create cleaning job form</h1>,
}))
vi.mock('@/features/cleaning-jobs/pages/CleaningJobShow', () => ({
  CleaningJobShow: () => <h1>Show cleaning job</h1>,
}))
// The edit page reads the Supabase client at import time; this suite only checks routing.
vi.mock('@/features/cleaning-jobs/pages/CleaningJobEdit', () => ({
  CleaningJobEdit: () => <h1>Edit cleaning job form</h1>,
}))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Suspense fallback={null}>
        <Routes>{cleaningJobsFeature.routes}</Routes>
      </Suspense>
    </MemoryRouter>,
  )
}

describe('cleaning jobs routes: create page access', () => {
  beforeEach(() => {
    access.calls = []
  })

  it('checks create access on the cleaning_jobs resource', () => {
    access.allowed = true
    renderAt('/cleaning-jobs/create')
    expect(access.calls).toContainEqual({ resource: 'cleaning_jobs', action: 'create' })
  })

  it('shows the form to someone who may create jobs', async () => {
    access.allowed = true
    renderAt('/cleaning-jobs/create')
    expect(
      await screen.findByRole('heading', { name: 'Create cleaning job form' }),
    ).toBeInTheDocument()
  })

  it('sends someone who may not create jobs back to the list, without showing the form', async () => {
    access.allowed = false
    renderAt('/cleaning-jobs/create')
    expect(await screen.findByRole('heading', { name: 'Cleaning Jobs list' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Create cleaning job form' })).toBeNull()
  })

  it('leaves the list itself open to everyone', async () => {
    access.allowed = false
    renderAt('/cleaning-jobs')
    expect(await screen.findByRole('heading', { name: 'Cleaning Jobs list' })).toBeInTheDocument()
  })
})

describe('cleaning jobs routes: show page', () => {
  it('shows one job to a User, who may not edit it', async () => {
    access.allowed = false
    renderAt('/cleaning-jobs/show/x')
    expect(await screen.findByRole('heading', { name: 'Show cleaning job' })).toBeInTheDocument()
  })
})
