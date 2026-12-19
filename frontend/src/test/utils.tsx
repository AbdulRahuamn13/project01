import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider'
import { TOKEN_KEY, USER_KEY } from '../auth/context'
import type { User } from '../api'

export type Handler = (init: { method: string; body: unknown; url: string }) => {
  status?: number
  body?: unknown
}

/** Stubs global fetch. Keys look like "POST /api/auth/otp/request" (path without query). */
export function mockFetch(routes: Record<string, Handler>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString()
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0]
    const handler = routes[`${method} ${path}`]
    if (!handler) {
      return new Response(JSON.stringify({ title: 'Not mocked', status: 404 }), { status: 404 })
    }
    const raw = init?.body
    const body = raw instanceof FormData ? raw : raw ? JSON.parse(String(raw)) : undefined
    const res = handler({ method, body, url })
    const status = res.status ?? 200
    return new Response(status === 204 ? null : JSON.stringify(res.body ?? {}), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

export function signInStored(user: User, token = 'test-token') {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname + location.search}</div>
}

/** Renders `element` at `path` inside a router + auth, plus a probe showing the current URL. */
export function renderAt(path: string, routePattern: string, element: ReactElement, extraRoutes?: ReactElement) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path={routePattern} element={element} />
          {extraRoutes}
          <Route path="*" element={<div>Other page</div>} />
        </Routes>
        <LocationProbe />
      </AuthProvider>
    </MemoryRouter>,
  )
}

export const testUser: User = {
  id: '11111111-1111-1111-1111-111111111111',
  phone: '+919876543210',
  name: 'Ravi',
  profileImageUrl: null,
  role: 'user',
  onboarded: true,
  providerId: null,
}

/** Calls of a mockFetch() spy whose path (without query) and method match. */
export function callsTo(fetchMock: ReturnType<typeof mockFetch>, method: string, path: string) {
  return fetchMock.mock.calls.filter(([input, init]) => {
    const url = typeof input === 'string' ? input : input.toString()
    return (init?.method ?? 'GET').toUpperCase() === method && url.split('?')[0] === path
  })
}

/** Makes navigator.geolocation answer with a fixed position (or an error code). */
export function mockGeolocation(result: { lat: number; lng: number } | { code: number }) {
  const getCurrentPosition = vi.fn((success: PositionCallback, failure?: PositionErrorCallback | null) => {
    if ('code' in result) failure?.({ code: result.code, message: 'denied' } as GeolocationPositionError)
    else success({ coords: { latitude: result.lat, longitude: result.lng } } as GeolocationPosition)
  })
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true })
  return getCurrentPosition
}
