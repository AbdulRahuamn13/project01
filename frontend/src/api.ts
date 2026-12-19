// Typed client for the Local Providers API (contracts: docs/api-v1.md + docs/api-v2.md; v2 wins).

export type CategoryKind = 'service' | 'shop' | 'craft'
export type ProviderType = 'shop' | 'skill'
export type Role = 'user' | 'admin'

export interface User {
  id: string
  phone: string
  name: string | null
  profileImageUrl: string | null
  role: Role
  onboarded: boolean
  providerId: string | null
}

export interface Category {
  id: number
  slug: string
  name: string
  kind: CategoryKind
  providerCount: number
}

export interface GeoLocation {
  lat: number
  lng: number
  approximate: boolean
}

export interface ProviderImage {
  id: string
  url: string
  caption: string | null
}

export interface ProviderSummary {
  id: string
  name: string
  categoryId: number
  categoryName: string
  categoryKind: CategoryKind
  type: ProviderType
  area: string
  maskedPhone: string
  averageRating: number
  reviewCount: number
  isVerified: boolean
  profileImageUrl: string | null
  location: GeoLocation
  /** Only when lat/lng were sent, rounded to 0.1. */
  distanceKm: number | null
}

export type RatingBreakdown = Record<'1' | '2' | '3' | '4' | '5', number>

export interface ProviderDetail extends ProviderSummary {
  description: string
  createdAt: string
  address: string | null
  images: ProviderImage[]
  ratingBreakdown: RatingBreakdown
  isMine: boolean
}

export interface OwnerReply {
  text: string
  createdAt: string
}

export interface Review {
  id: string
  rating: number
  comment: string
  authorName: string
  authorImageUrl: string | null
  createdAt: string
  updatedAt: string | null
  isMine: boolean
  imageUrls: string[]
  ownerReply: OwnerReply | null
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

export type ProviderSort = 'relevance' | 'distance' | 'rating_desc' | 'rating_asc' | 'newest' | 'name'

export interface ProviderQuery {
  categoryId?: number
  kind?: CategoryKind
  type?: ProviderType
  q?: string
  lat?: number
  lng?: number
  radiusKm?: number
  minRating?: number
  maxRating?: number
  verifiedOnly?: boolean
  sort?: ProviderSort
  page?: number
  pageSize?: number
}

export interface ProviderInput {
  name: string
  categoryId: number
  type: ProviderType
  phone: string
  area: string
  address?: string
  description?: string
  lat: number
  lng: number
  profileImageUrl?: string
}

export interface AdminProviderInput extends ProviderInput {
  isVerified: boolean
  ownerPhone?: string
}

export interface ReviewInput {
  rating: number
  comment?: string
  imageUrls?: string[]
}

export type ReviewSort = 'newest' | 'highest' | 'lowest'

export interface ReviewQuery {
  sort?: ReviewSort
  withImages?: boolean
  page?: number
  pageSize?: number
}

export type VerificationStatus = 'pending' | 'approved' | 'rejected'

export interface VerificationRequest {
  id: string
  providerId: string
  providerName: string
  status: VerificationStatus
  message: string
  evidenceUrls: string[]
  adminNote: string | null
  createdAt: string
  decidedAt: string | null
}

export interface MerchantStats {
  averageRating: number
  reviewCount: number
  ratingBreakdown: RatingBreakdown
  reviewsLast30Days: number
  unrepliedReviews: number
  isVerified: boolean
  pendingVerification: boolean
}

export interface AdminStats {
  users: number
  providers: number
  verifiedProviders: number
  reviews: number
  pendingVerifications: number
  openReports: number
}

export interface AdminUser {
  id: string
  phone: string
  name: string | null
  role: Role
  providerId: string | null
  createdAt: string
}

export interface AdminProvider extends ProviderSummary {
  ownerPhone: string | null
  address: string | null
  exactLocation: GeoLocation
  createdAt: string
}

export interface Report {
  id: string
  reviewId: string
  providerId: string
  providerName: string
  reviewRating: number
  reviewComment: string
  reviewImageUrls: string[]
  reviewHidden: boolean
  reporterPhone: string
  reason: string
  status: 'open' | 'resolved'
  resolution: 'hidden' | 'dismissed' | null
  createdAt: string
}

export interface CategoryInput {
  name: string
  slug: string
  kind: CategoryKind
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

/** Thrown before any request when a picked file can't be uploaded. */
export class UploadValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UploadValidationError'
  }
}

const rawBase = (import.meta.env.VITE_API_URL ?? '') as string
export const API_BASE = rawBase.replace(/\/+$/, '')

/** Image URLs from the API are relative (`/uploads/...`); prefix them with the API origin. */
export function assetUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined
  if (/^(https?:|data:|blob:)/i.test(url)) return url
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`
}

export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024
export const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const UPLOAD_ACCEPT = UPLOAD_TYPES.join(',')

/** Client-side check that mirrors the server rules. Returns a friendly message, or null if fine. */
export function checkImageFile(file: File): string | null {
  if (!UPLOAD_TYPES.includes(file.type)) return `“${file.name}” isn't a JPEG, PNG or WebP image.`
  if (file.size > UPLOAD_MAX_BYTES) return `“${file.name}” is larger than 5 MB. Please pick a smaller photo.`
  return null
}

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
  form?: FormData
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
    body: options.form ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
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

type QueryValue = string | number | boolean | undefined | null

export function toQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue
    search.set(key, String(value))
  }
  const s = search.toString()
  return s ? `?${s}` : ''
}

/** Query string for GET /api/providers (exported for tests). */
export function providerQueryString(query: ProviderQuery): string {
  const hasPoint = query.lat !== undefined && query.lng !== undefined
  return toQuery({
    q: query.q,
    categoryId: query.categoryId,
    kind: query.kind,
    type: query.type,
    verifiedOnly: query.verifiedOnly ? 'true' : undefined,
    minRating: query.minRating,
    maxRating: query.maxRating,
    lat: hasPoint ? query.lat : undefined,
    lng: hasPoint ? query.lng : undefined,
    // radiusKm and sort=distance are only valid with a position (the API answers 400 otherwise).
    radiusKm: hasPoint ? query.radiusKm : undefined,
    sort: query.sort === 'distance' && !hasPoint ? undefined : query.sort,
    page: query.page,
    pageSize: query.pageSize,
  })
}

const enc = encodeURIComponent

export const api = {
  // ---------- Auth & me ----------
  requestOtp: (phone: string) =>
    request<OtpRequestResponse>('/api/auth/otp/request', { method: 'POST', body: { phone } }),

  verifyOtp: (phone: string, code: string) =>
    request<OtpVerifyResponse>('/api/auth/otp/verify', { method: 'POST', body: { phone, code } }),

  getMe: (signal?: AbortSignal) => request<User>('/api/me', { signal }),

  updateMe: (input: { name?: string | null; profileImageUrl?: string | null }) =>
    request<User>('/api/me', { method: 'PUT', body: input }),

  completeOnboardingAsUser: () => request<User>('/api/me/onboarding', { method: 'POST', body: { as: 'user' } }),

  // ---------- Uploads ----------
  /** Validates (JPEG/PNG/WebP, ≤ 5 MB) and uploads one image. Returns the relative URL. */
  uploadImage: async (file: File): Promise<string> => {
    const problem = checkImageFile(file)
    if (problem) throw new UploadValidationError(problem)
    const form = new FormData()
    form.append('file', file)
    const res = await request<{ url: string }>('/api/uploads', { method: 'POST', form })
    return res.url
  },

  // ---------- Categories ----------
  getCategories: (signal?: AbortSignal) => request<Category[]>('/api/categories', { signal }),

  // ---------- Providers ----------
  getProviders: (query: ProviderQuery = {}, signal?: AbortSignal) =>
    request<Paged<ProviderSummary>>(`/api/providers${providerQueryString(query)}`, { signal }),

  getProvider: (id: string, signal?: AbortSignal) => request<ProviderDetail>(`/api/providers/${enc(id)}`, { signal }),

  getProviderPhone: (id: string) => request<{ phone: string }>(`/api/providers/${enc(id)}/phone`),

  createProvider: (input: ProviderInput) => request<ProviderDetail>('/api/providers', { method: 'POST', body: input }),

  updateProvider: (id: string, input: ProviderInput) =>
    request<ProviderDetail>(`/api/providers/${enc(id)}`, { method: 'PUT', body: input }),

  addProviderImage: (id: string, url: string, caption?: string) =>
    request<ProviderImage>(`/api/providers/${enc(id)}/images`, {
      method: 'POST',
      body: { url, caption: caption || undefined },
    }),

  deleteProviderImage: (id: string, imageId: string) =>
    request<void>(`/api/providers/${enc(id)}/images/${enc(imageId)}`, { method: 'DELETE' }),

  requestVerification: (id: string, message: string, evidenceUrls: string[]) =>
    request<VerificationRequest>(`/api/providers/${enc(id)}/verification-requests`, {
      method: 'POST',
      body: { message, evidenceUrls },
    }),

  getVerificationRequests: (id: string, signal?: AbortSignal) =>
    request<VerificationRequest[]>(`/api/providers/${enc(id)}/verification-requests`, { signal }),

  // ---------- Reviews ----------
  getReviews: (providerId: string, query: ReviewQuery = {}, signal?: AbortSignal) =>
    request<Paged<Review>>(
      `/api/providers/${enc(providerId)}/reviews${toQuery({
        sort: query.sort,
        withImages: query.withImages ? 'true' : undefined,
        page: query.page,
        pageSize: query.pageSize,
      })}`,
      { signal },
    ),

  createReview: (providerId: string, input: ReviewInput) =>
    request<Review>(`/api/providers/${enc(providerId)}/reviews`, { method: 'POST', body: input }),

  updateReview: (reviewId: string, input: ReviewInput) =>
    request<Review>(`/api/reviews/${enc(reviewId)}`, { method: 'PUT', body: input }),

  deleteReview: (reviewId: string) => request<void>(`/api/reviews/${enc(reviewId)}`, { method: 'DELETE' }),

  replyToReview: (reviewId: string, text: string) =>
    request<Review>(`/api/reviews/${enc(reviewId)}/reply`, { method: 'POST', body: { text } }),

  deleteReply: (reviewId: string) => request<void>(`/api/reviews/${enc(reviewId)}/reply`, { method: 'DELETE' }),

  reportReview: (reviewId: string, reason: string) =>
    request<void>(`/api/reviews/${enc(reviewId)}/report`, { method: 'POST', body: { reason } }),

  // ---------- Merchant ----------
  getMyProvider: (signal?: AbortSignal) => request<ProviderDetail>('/api/me/provider', { signal }),

  getMyStats: (signal?: AbortSignal) => request<MerchantStats>('/api/me/provider/stats', { signal }),

  // ---------- Admin ----------
  admin: {
    getStats: (signal?: AbortSignal) => request<AdminStats>('/api/admin/stats', { signal }),

    getUsers: (query: { q?: string; page?: number; pageSize?: number } = {}, signal?: AbortSignal) =>
      request<Paged<AdminUser>>(`/api/admin/users${toQuery(query)}`, { signal }),

    setUserRole: (id: string, role: Role) =>
      request<AdminUser>(`/api/admin/users/${enc(id)}/role`, { method: 'PUT', body: { role } }),

    getProviders: (
      query: { q?: string; verified?: boolean; page?: number; pageSize?: number } = {},
      signal?: AbortSignal,
    ) =>
      request<Paged<AdminProvider>>(
        `/api/admin/providers${toQuery({
          q: query.q,
          verified: query.verified === undefined ? undefined : String(query.verified),
          page: query.page,
          pageSize: query.pageSize,
        })}`,
        { signal },
      ),

    createProvider: (input: AdminProviderInput) =>
      request<ProviderDetail>('/api/admin/providers', { method: 'POST', body: input }),

    setVerified: (id: string, isVerified: boolean) =>
      request<void>(`/api/admin/providers/${enc(id)}/verified`, { method: 'PUT', body: { isVerified } }),

    deleteProvider: (id: string) => request<void>(`/api/admin/providers/${enc(id)}`, { method: 'DELETE' }),

    getVerificationRequests: (status: VerificationStatus = 'pending', signal?: AbortSignal) =>
      request<VerificationRequest[]>(`/api/admin/verification-requests${toQuery({ status })}`, { signal }),

    decideVerification: (id: string, approve: boolean, note?: string) =>
      request<VerificationRequest>(`/api/admin/verification-requests/${enc(id)}/decision`, {
        method: 'POST',
        body: { approve, note: note || undefined },
      }),

    getReports: (status: 'open' | 'resolved' = 'open', signal?: AbortSignal) =>
      request<Report[]>(`/api/admin/reports${toQuery({ status })}`, { signal }),

    resolveReport: (id: string, action: 'hide_review' | 'dismiss') =>
      request<Report>(`/api/admin/reports/${enc(id)}/resolve`, { method: 'POST', body: { action } }),

    setReviewHidden: (id: string, hidden: boolean) =>
      request<void>(`/api/admin/reviews/${enc(id)}/hidden`, { method: 'PUT', body: { hidden } }),

    createCategory: (input: CategoryInput) =>
      request<Category>('/api/admin/categories', { method: 'POST', body: input }),

    updateCategory: (id: number, input: CategoryInput) =>
      request<Category>(`/api/admin/categories/${id}`, { method: 'PUT', body: input }),
  },
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** A friendly message for any thrown value. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof UploadValidationError) return error.message
  if (error instanceof ApiError) {
    if (error.status >= 500) return 'The server had a problem. Please try again in a moment.'
    if (error.status === 403) return "You don't have permission to do that."
    return error.problem?.detail || Object.values(error.fieldErrors)[0] || error.problem?.title || fallback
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

export const TYPE_LABELS: Record<ProviderType, string> = {
  shop: 'Shop',
  skill: 'Skill',
}
