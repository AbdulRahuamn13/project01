import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { setAuthToken, setUnauthorizedHandler } from '../api'

afterEach(() => {
  cleanup()
  localStorage.clear()
  setAuthToken(null)
  setUnauthorizedHandler(null)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
