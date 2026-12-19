/** Only allow in-app paths as a return target (no protocol-relative or absolute URLs). */
export function safeReturnTo(value: string | null | undefined, fallback = '/'): string {
  if (!value) return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  return value
}

export function loginPath(returnTo: string): string {
  return `/login?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`
}

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

export function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : dateFormat.format(d)
}

/** Light client-side check; the server is the source of truth. */
export function looksLikePhone(value: string): boolean {
  const digits = value.replace(/[\s-]/g, '')
  return /^\d{10}$/.test(digits) || /^\+\d{8,15}$/.test(digits)
}

export function normalizePhoneInput(value: string): string {
  return value.replace(/[\s-]/g, '')
}
