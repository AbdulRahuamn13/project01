import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError, setAuthToken, setUnauthorizedHandler, type User } from '../api'
import { AuthContext, TOKEN_KEY, USER_KEY, type AuthState } from './context'

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    const t = readStoredToken()
    // Set synchronously so the very first requests carry the token.
    setAuthToken(t)
    return t
  })
  const [user, setUser] = useState<User | null>(() => (readStoredToken() ? readStoredUser() : null))
  const [checking, setChecking] = useState<boolean>(() => readStoredToken() !== null)

  const signOut = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setAuthToken(null)
    setToken(null)
    setUser(null)
  }, [])

  const signIn = useCallback((newToken: string, newUser: User) => {
    localStorage.setItem(TOKEN_KEY, newToken)
    localStorage.setItem(USER_KEY, JSON.stringify(newUser))
    setAuthToken(newToken)
    setToken(newToken)
    setUser(newUser)
  }, [])

  const updateUser = useCallback((newUser: User) => {
    localStorage.setItem(USER_KEY, JSON.stringify(newUser))
    setUser(newUser)
  }, [])

  const refresh = useCallback(async (): Promise<User | null> => {
    if (!readStoredToken()) return null
    try {
      const me = await api.getMe()
      updateUser(me)
      return me
    } catch (error) {
      // 401 is handled by the unauthorized handler (session cleared).
      if (error instanceof ApiError && error.status === 401) return null
      throw error
    }
  }, [updateUser])

  // Any 401 from an authenticated request clears the session.
  useEffect(() => {
    setUnauthorizedHandler(signOut)
    return () => setUnauthorizedHandler(null)
  }, [signOut])

  // Re-validate a stored session once on start-up.
  useEffect(() => {
    if (!readStoredToken()) return
    let cancelled = false
    refresh()
      .catch(() => {
        /* Network errors: keep the stored session and try again later. */
      })
      .finally(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [refresh])

  const value = useMemo<AuthState>(
    () => ({ token, user, checking, signIn, signOut, refresh, updateUser }),
    [token, user, checking, signIn, signOut, refresh, updateUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
