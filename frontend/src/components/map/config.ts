import type { LatLng } from '../../lib'

/** OpenStreetMap's standard tiles. Their usage policy requires the attribution below. */
export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

/** Where maps start when we know nothing about the person's position (Nooranad, Kerala). */
export const DEFAULT_CENTER: LatLng = { lat: 9.18, lng: 76.63 }
export const DEFAULT_ZOOM = 11

/** Skill providers only publish a position rounded to about 1 km. */
export const APPROX_RADIUS_M = 1000
