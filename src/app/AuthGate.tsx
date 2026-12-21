import type { ReactNode } from 'react'
import { useIsAuthenticated } from '@refinedev/core'

interface AuthGateProps {
  children: ReactNode
  fallback: ReactNode
  /**
   * Which settled state to keep mounted during a background `authProvider.check()` refetch instead
   * of flashing `null` (`authenticated` for the signed-in shell, `unauthenticated` for auth forms
   * so `register`/`forgotPassword` invalidations do not wipe typed credentials).
   */
  keepDuringRefetch: 'authenticated' | 'unauthenticated'
}

/**
 * Replaces Refine's `<Authenticated>`, which unmounts its children to `null` whenever
 * `isFetching` is true—even on background refetches when the current auth state is already known.
 */
export function AuthGate({ children, fallback, keepDuringRefetch }: AuthGateProps) {
  const { data, isLoading, isFetching } = useIsAuthenticated()

  if (isLoading) return null

  const authenticated = data?.authenticated === true
  if (isFetching) {
    if (authenticated && keepDuringRefetch === 'authenticated') return children
    if (!authenticated && keepDuringRefetch === 'unauthenticated') return fallback
    return null
  }

  return authenticated ? children : fallback
}
