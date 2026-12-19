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

/** Up to two initials for an avatar placeholder. */
export function initials(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[words.length - 1][0]
  return letters.toUpperCase()
}

/** "800 m" / "3.4 km". */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(100, Math.round((km * 1000) / 100) * 100)} m`
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`
}

export function pluralize(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`
}

export interface LatLng {
  lat: number
  lng: number
}

export type GeoResult = { ok: true; position: LatLng } | { ok: false; message: string }

/** Wraps navigator.geolocation with friendly error messages. Never rejects. */
export function getCurrentPosition(): Promise<GeoResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ok: false, message: "Your browser can't share your location. You can set it on the map instead." })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ ok: true, position: { lat: pos.coords.latitude, lng: pos.coords.longitude } }),
      (err) => {
        const message =
          err.code === 1
            ? 'Location permission was denied. Allow location for this site in your browser settings, or use the map.'
            : err.code === 3
              ? 'Finding your location took too long. Please try again.'
              : "We couldn't find your location. Please try again."
        resolve({ ok: false, message })
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    )
  })
}
