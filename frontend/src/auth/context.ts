import { createContext, useContext } from 'react'
import type { User } from '../api'

export interface AuthState {
  token: string | null
  user: User | null
  /** True while the stored session is being re-checked with GET /api/me. */
  checking: boolean
  signIn: (token: string, user: User) => void
  signOut: () => void
  /** Re-reads the user from GET /api/me. Returns the fresh user, or null if signed out. */
  refresh: () => Promise<User | null>
  /** Replace the stored user (e.g. after PUT /api/me). */
  updateUser: (user: User) => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

export const TOKEN_KEY = 'lp.token'
export const USER_KEY = 'lp.user'
