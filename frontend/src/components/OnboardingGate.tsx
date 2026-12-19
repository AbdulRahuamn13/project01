import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/context'

const EXEMPT = ['/onboarding', '/login', '/become-provider']

/** Signed-in people who haven't answered "What brings you here?" are sent to the question first. */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const { user, token } = useAuth()
  const location = useLocation()
  if (token && user && user.onboarded === false && !EXEMPT.includes(location.pathname)) {
    const returnTo = location.pathname + location.search
    return <Navigate to={`/onboarding?returnTo=${encodeURIComponent(returnTo)}`} replace />
  }
  return <>{children}</>
}
