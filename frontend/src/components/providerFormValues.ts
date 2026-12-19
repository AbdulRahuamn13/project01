import type { AdminProviderInput, ProviderDetail, ProviderType } from '../api'
import { looksLikePhone, normalizePhoneInput, type LatLng } from '../lib'

export const DESCRIPTION_MAX = 1000
export const ADDRESS_MAX = 200

export interface ProviderFormValues {
  name: string
  categoryId: string
  type: ProviderType | ''
  phone: string
  area: string
  address: string
  description: string
  location: LatLng | null
  profileImageUrl: string | null
  isVerified: boolean
  ownerPhone: string
}

export type FieldErrors = Partial<Record<keyof ProviderFormValues | 'lat' | 'lng', string>>

export function emptyProviderValues(phone = ''): ProviderFormValues {
  return {
    name: '',
    categoryId: '',
    type: '',
    phone,
    area: '',
    address: '',
    description: '',
    location: null,
    profileImageUrl: null,
    isVerified: true,
    ownerPhone: '',
  }
}

/** `phone`: the full number (ProviderDetail only has the masked one; fetch it with GET /api/providers/{id}/phone). */
export function valuesFromProvider(p: ProviderDetail, phone: string): ProviderFormValues {
  return {
    name: p.name,
    categoryId: String(p.categoryId),
    type: p.type,
    phone,
    area: p.area,
    address: p.address ?? '',
    description: p.description ?? '',
    location: { lat: p.location.lat, lng: p.location.lng },
    profileImageUrl: p.profileImageUrl,
    isVerified: p.isVerified,
    ownerPhone: '',
  }
}

export function validateProviderValues(v: ProviderFormValues, admin: boolean): FieldErrors {
  const errors: FieldErrors = {}
  const name = v.name.trim()
  const area = v.area.trim()
  if (name.length < 2 || name.length > 100) errors.name = 'Name must be 2 to 100 characters.'
  if (!v.categoryId) errors.categoryId = 'Choose a category.'
  if (!v.type) errors.type = 'Choose shop or skill.'
  if (!looksLikePhone(normalizePhoneInput(v.phone))) errors.phone = 'Enter a valid phone number.'
  if (area.length < 2 || area.length > 100) errors.area = 'Area must be 2 to 100 characters.'
  if (v.type === 'shop' && v.address.length > ADDRESS_MAX) errors.address = `Keep the address under ${ADDRESS_MAX} characters.`
  if (v.description.length > DESCRIPTION_MAX) errors.description = `Keep the description under ${DESCRIPTION_MAX} characters.`
  if (!v.location) errors.location = 'Set your location: use your current location or tap the map.'
  if (admin && v.ownerPhone.trim() && !looksLikePhone(normalizePhoneInput(v.ownerPhone))) {
    errors.ownerPhone = 'Enter a valid phone number, or leave it empty.'
  }
  return errors
}

/** Builds the request body for POST/PUT /api/providers (and POST /api/admin/providers). */
export function toProviderInput(v: ProviderFormValues): AdminProviderInput {
  const isShop = v.type === 'shop'
  const input: AdminProviderInput = {
    name: v.name.trim(),
    categoryId: Number(v.categoryId),
    type: v.type as ProviderType,
    phone: normalizePhoneInput(v.phone),
    area: v.area.trim(),
    description: v.description.trim(),
    lat: v.location!.lat,
    lng: v.location!.lng,
    isVerified: v.isVerified,
  }
  if (isShop && v.address.trim()) input.address = v.address.trim()
  if (v.profileImageUrl) input.profileImageUrl = v.profileImageUrl
  if (v.ownerPhone.trim()) input.ownerPhone = normalizePhoneInput(v.ownerPhone)
  return input
}

