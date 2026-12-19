// Typed client for the Local Providers API (contract: docs/api-v1.md).

export type CategoryKind = 'service' | 'shop' | 'craft'

export interface User {
  id: string
  phone: string
  name: string | null
  providerId: string | null
}

export interface Category {
  id: number
  slug: string
  name: string
  kind: CategoryKind
  providerCount: number
}

export interface ProviderSummary {
  id: string
  name: string
  categoryId: number
  categoryName: string
  area: string
  maskedPhone: string
  averageRating: number
  reviewCount: number
}

export interface ProviderDetail extends ProviderSummary {
  description: string
  createdAt: string
}

export interface Review {
  id: string
  rating: number
  comment: string
  authorName: string
  createdAt: string
  isMine: boolean
}

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface OtpRequestResponse {
  phone: string
  expiresInSeconds: number
  devCode?: string
}

export interface OtpVerifyResponse {
  token: string
  user: User
}

export type ProviderSort = 'rating' | 'newest' | 'name'

export interface ProviderQuery {
  categoryId?: number
  q?: string
  sort?: ProviderSort
  page?: number
  pageSize?: number
}

export interface CreateProviderInput {
  name: string
  categoryId: number
  phone: string
  area: string
  description: string
}

export interface CreateReviewInput {
  rating: number
  comment?: string
}

/** ASP.NET Core ProblemDetails. */
export interface ProblemDetails {
  title?: string
  status?: number
  detail?: string
  errors?: Record<string, string[]>
}

export class ApiError extends Error {
  readonly status: number
  readonly problem: ProblemDetails | null

  constructor(status: number, problem: ProblemDetails | null) {
    super(problem?.detail || problem?.title || `Request failed (${status})`)
    this.name = 'ApiError'
    this.status = status
    this.problem = problem
  }

  /** Validation errors keyed by camelCase field name. */
  get fieldErrors(): Record<string, string> {
    const result: Record<string, string> = {}
    const errors = this.problem?.errors ?? {}
    for (const [key, messages] of Object.entries(errors)) {
      if (!messages?.length) continue
      const field = key.replace(/^\$\./, '')
      const camel = field.charAt(0).toLowerCase() + field.slice(1)
      result[camel] = messages[0]
    }
    return result
  }
}

const rawBase = (import.meta.env.VITE_API_URL ?? '') as string
export const API_BASE = rawBase.replace(/\/+$/, '')

let authToken: string | null = null
let onUnauthorized: (() => void) | null = null

/** Set by the auth context; used for the Authorization header. */
export function setAuthToken(token: string | null) {
  authToken = token
}

/** Called whenever an authenticated request comes back 401. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const sentToken = authToken
  if (sentToken) headers.Authorization = `Bearer ${sentToken}`

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  })

  if (response.status === 401 && sentToken) {
    onUnauthorized?.()
  }

  if (!response.ok) {
    let problem: ProblemDetails | null = null
    try {
      problem = (await response.json()) as ProblemDetails
    } catch {
      problem = null
    }
    throw new ApiError(response.status, problem)
  }

  if (response.status === 204) return undefined as T
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue
    search.set(key, String(value))
  }
  const s = search.toString()
  return s ? `?${s}` : ''
}

export const api = {
  requestOtp: (phone: string) =>
    request<OtpRequestResponse>('/api/auth/otp/request', { method: 'POST', body: { phone } }),

  verifyOtp: (phone: string, code: string) =>
    request<OtpVerifyResponse>('/api/auth/otp/verify', { method: 'POST', body: { phone, code } }),

  getMe: (signal?: AbortSignal) => request<User>('/api/me', { signal }),

  updateMe: (name: string) => request<User>('/api/me', { method: 'PUT', body: { name } }),

  getCategories: (signal?: AbortSignal) => request<Category[]>('/api/categories', { signal }),

  getProviders: (query: ProviderQuery = {}, signal?: AbortSignal) =>
    request<Paged<ProviderSummary>>(
      `/api/providers${toQuery({
        categoryId: query.categoryId,
        q: query.q,
        sort: query.sort,
        page: query.page,
        pageSize: query.pageSize,
      })}`,
      { signal },
    ),

  getProvider: (id: string, signal?: AbortSignal) =>
    request<ProviderDetail>(`/api/providers/${encodeURIComponent(id)}`, { signal }),

  getProviderPhone: (id: string) =>
    request<{ phone: string }>(`/api/providers/${encodeURIComponent(id)}/phone`),

  createProvider: (input: CreateProviderInput) =>
    request<ProviderDetail>('/api/providers', { method: 'POST', body: input }),

  getReviews: (providerId: string, page = 1, pageSize = 20, signal?: AbortSignal) =>
    request<Paged<Review>>(
      `/api/providers/${encodeURIComponent(providerId)}/reviews${toQuery({ page, pageSize })}`,
      { signal },
    ),

  createReview: (providerId: string, input: CreateReviewInput) =>
    request<Review>(`/api/providers/${encodeURIComponent(providerId)}/reviews`, {
      method: 'POST',
      body: input,
    }),

  deleteReview: (reviewId: string) =>
    request<void>(`/api/reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' }),
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** A friendly message for any thrown value. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) {
    if (error.status >= 500) return 'The server had a problem. Please try again in a moment.'
    return error.problem?.detail || error.problem?.title || fallback
  }
  if (error instanceof TypeError) return 'Could not reach the server. Check your connection and try again.'
  return fallback
}

export const KIND_LABELS: Record<CategoryKind, string> = {
  service: 'Services',
  shop: 'Shops',
  craft: 'Crafts & art',
}

export const KIND_ORDER: CategoryKind[] = ['service', 'shop', 'craft']
