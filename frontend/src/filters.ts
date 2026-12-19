// Browse filters <-> URL search params <-> API query.
import type { CategoryKind, ProviderQuery, ProviderSort, ProviderType } from './api'
import type { LatLng } from './lib'

export const RADIUS_OPTIONS = [1, 2, 5, 10, 25, 50] as const
export const DEFAULT_RADIUS = 10
export const MIN_RATING_OPTIONS = [3, 4, 4.5] as const

export const SORT_OPTIONS: { value: ProviderSort; label: string; needsLocation?: boolean }[] = [
  { value: 'relevance', label: 'Best match' },
  { value: 'distance', label: 'Nearest first', needsLocation: true },
  { value: 'rating_desc', label: 'Highest rating' },
  { value: 'rating_asc', label: 'Lowest rating' },
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'Name (A–Z)' },
]

export interface BrowseFilters {
  q: string
  categoryId?: number
  kind?: CategoryKind
  type?: ProviderType
  verifiedOnly: boolean
  minRating?: number
  /** Explicit sort from the URL; undefined = the default for the current mode. */
  sort?: ProviderSort
  near: boolean
  radiusKm: number
  view: 'list' | 'map'
}

const KINDS: CategoryKind[] = ['service', 'shop', 'craft']
const TYPES: ProviderType[] = ['shop', 'skill']
const SORTS = SORT_OPTIONS.map((s) => s.value)

export function filtersFromParams(params: URLSearchParams): BrowseFilters {
  const categoryRaw = params.get('categoryId')
  const kind = params.get('kind') as CategoryKind | null
  const type = params.get('type') as ProviderType | null
  let sort = params.get('sort') as ProviderSort | 'rating' | null
  if (sort === 'rating') sort = 'rating_desc' // v1 links
  const minRating = Number(params.get('minRating'))
  const radius = Number(params.get('radius'))
  return {
    q: params.get('q') ?? '',
    categoryId: categoryRaw && /^\d+$/.test(categoryRaw) ? Number(categoryRaw) : undefined,
    kind: kind && KINDS.includes(kind) ? kind : undefined,
    type: type && TYPES.includes(type) ? type : undefined,
    verifiedOnly: params.get('verified') === '1',
    minRating: minRating > 0 && minRating <= 5 ? minRating : undefined,
    sort: sort && SORTS.includes(sort) ? sort : undefined,
    near: params.get('near') === '1',
    radiusKm: (RADIUS_OPTIONS as readonly number[]).includes(radius) ? radius : DEFAULT_RADIUS,
    view: params.get('view') === 'map' ? 'map' : 'list',
  }
}

export function filtersToParams(f: BrowseFilters): URLSearchParams {
  const p = new URLSearchParams()
  if (f.q) p.set('q', f.q)
  if (f.categoryId !== undefined) p.set('categoryId', String(f.categoryId))
  if (f.kind) p.set('kind', f.kind)
  if (f.type) p.set('type', f.type)
  if (f.verifiedOnly) p.set('verified', '1')
  if (f.minRating !== undefined) p.set('minRating', String(f.minRating))
  if (f.sort) p.set('sort', f.sort)
  if (f.near) {
    p.set('near', '1')
    if (f.radiusKm !== DEFAULT_RADIUS) p.set('radius', String(f.radiusKm))
  }
  if (f.view === 'map') p.set('view', 'map')
  return p
}

/** The sort actually used: distance by default when "near me" is on; never distance without a position. */
export function effectiveSort(f: BrowseFilters, hasPosition: boolean): ProviderSort {
  const wanted = f.sort ?? (f.near ? 'distance' : 'relevance')
  if (wanted === 'distance' && !hasPosition) return 'relevance'
  return wanted
}

export function toProviderQuery(f: BrowseFilters, position: LatLng | null, page: number, pageSize: number): ProviderQuery {
  const usePosition = f.near && position !== null
  return {
    q: f.q || undefined,
    categoryId: f.categoryId,
    kind: f.kind,
    type: f.type,
    verifiedOnly: f.verifiedOnly || undefined,
    minRating: f.minRating,
    lat: usePosition ? position.lat : undefined,
    lng: usePosition ? position.lng : undefined,
    radiusKm: usePosition ? f.radiusKm : undefined,
    sort: effectiveSort(f, usePosition),
    page,
    pageSize,
  }
}
