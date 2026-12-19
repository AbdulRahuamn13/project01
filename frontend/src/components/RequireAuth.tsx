import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { loginPath } from '../lib'

/** Redirects to /login?returnTo=<current page> when signed out. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { token } = useAuth()
  const location = useLocation()
  if (!token) {
    return <Navigate to={loginPath(location.pathname + location.search)} replace />
  }
  return <>{children}</>
}
