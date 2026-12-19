import { describe, expect, it } from 'vitest'
import { providerQueryString } from './api'
import { filtersFromParams, filtersToParams, toProviderQuery } from './filters'

const qs = (search: string, position: { lat: number; lng: number } | null = null, page = 1) =>
  providerQueryString(toProviderQuery(filtersFromParams(new URLSearchParams(search)), position, page, 20))

describe('browse filters → API query string', () => {
  it('defaults to relevance with paging only', () => {
    expect(qs('')).toBe('?sort=relevance&page=1&pageSize=20')
  })

  it('maps every filter to the contract names', () => {
    const search = new URLSearchParams(qs('q=tailor&categoryId=4&kind=craft&type=skill&verified=1&minRating=4&sort=rating_asc'))
    expect(Object.fromEntries(search)).toEqual({
      q: 'tailor',
      categoryId: '4',
      kind: 'craft',
      type: 'skill',
      verifiedOnly: 'true',
      minRating: '4',
      sort: 'rating_asc',
      page: '1',
      pageSize: '20',
    })
  })

  it('near me sends lat/lng/radiusKm and sorts by distance by default', () => {
    const search = new URLSearchParams(qs('near=1&radius=5', { lat: 9.18, lng: 76.63 }))
    expect(search.get('lat')).toBe('9.18')
    expect(search.get('lng')).toBe('76.63')
    expect(search.get('radiusKm')).toBe('5')
    expect(search.get('sort')).toBe('distance')
  })

  it('near me keeps an explicit sort, and uses 10 km when no radius is given', () => {
    const search = new URLSearchParams(qs('near=1&sort=rating_desc', { lat: 1, lng: 2 }))
    expect(search.get('radiusKm')).toBe('10')
    expect(search.get('sort')).toBe('rating_desc')
  })

  it('never sends radius or sort=distance without a position (the API would answer 400)', () => {
    const search = new URLSearchParams(qs('near=1&radius=5&sort=distance', null))
    expect(search.has('lat')).toBe(false)
    expect(search.has('radiusKm')).toBe(false)
    expect(search.get('sort')).toBe('relevance')
  })

  it("ignores junk values and maps v1's sort=rating", () => {
    const f = filtersFromParams(new URLSearchParams('kind=boats&type=x&minRating=9&radius=7&sort=rating&categoryId=abc'))
    expect(f).toMatchObject({ kind: undefined, type: undefined, minRating: undefined, radiusKm: 10, sort: 'rating_desc', categoryId: undefined })
  })

  it('round-trips through the URL', () => {
    const f = filtersFromParams(new URLSearchParams('q=a&categoryId=2&type=shop&verified=1&near=1&radius=25&view=map'))
    expect(filtersFromParams(filtersToParams(f))).toEqual(f)
  })
})
