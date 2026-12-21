import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const authState = vi.hoisted(() => {
  const value: {
    data: { authenticated: boolean } | undefined
    isLoading: boolean
    isFetching: boolean
  } = { data: undefined, isLoading: false, isFetching: false }
  return { value }
})

vi.mock('@refinedev/core', () => ({
  useIsAuthenticated: () => authState.value,
}))

const { AuthGate } = await import('@/app/AuthGate')

describe('AuthGate', () => {
  it('renders nothing while the initial auth check is loading', () => {
    authState.value = { data: undefined, isLoading: true, isFetching: true }
    const { container } = render(
      <AuthGate fallback={<span>login form</span>} keepDuringRefetch="unauthenticated">
        <span>app shell</span>
      </AuthGate>,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('keeps unauthenticated children mounted during a background refetch', () => {
    authState.value = { data: { authenticated: false }, isLoading: false, isFetching: true }
    render(
      <AuthGate fallback={<span>login form</span>} keepDuringRefetch="unauthenticated">
        <span>app shell</span>
      </AuthGate>,
    )
    expect(screen.getByText('login form')).toBeInTheDocument()
  })

  it('waits during refetch when an authenticated user is transitioning to signed out', () => {
    authState.value = { data: { authenticated: true }, isLoading: false, isFetching: true }
    const { container } = render(
      <AuthGate fallback={<span>login form</span>} keepDuringRefetch="unauthenticated">
        <span>app shell</span>
      </AuthGate>,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('keeps authenticated children mounted during a background refetch', () => {
    authState.value = { data: { authenticated: true }, isLoading: false, isFetching: true }
    render(
      <AuthGate fallback={<span>redirect login</span>} keepDuringRefetch="authenticated">
        <span>app shell</span>
      </AuthGate>,
    )
    expect(screen.getByText('app shell')).toBeInTheDocument()
  })

  it('waits during refetch when an unauthenticated user is transitioning to signed in', () => {
    authState.value = { data: { authenticated: false }, isLoading: false, isFetching: true }
    const { container } = render(
      <AuthGate fallback={<span>redirect login</span>} keepDuringRefetch="authenticated">
        <span>app shell</span>
      </AuthGate>,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
