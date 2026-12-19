import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  api,
  errorMessage,
  isAbortError,
  KIND_LABELS,
  KIND_ORDER,
  type Category,
  type ProviderSummary,
} from '../api'
import { ProviderCard } from '../components/ProviderCard'
import { ResultsMap } from '../components/map'
import { ErrorMessage, Loading } from '../components/Status'
import {
  effectiveSort,
  filtersFromParams,
  filtersToParams,
  MIN_RATING_OPTIONS,
  RADIUS_OPTIONS,
  SORT_OPTIONS,
  toProviderQuery,
  type BrowseFilters,
} from '../filters'
import { getCurrentPosition, type LatLng } from '../lib'

const PAGE_SIZE = 20

export function ProvidersPage() {
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => filtersFromParams(params), [params])

  const [categories, setCategories] = useState<Category[]>([])
  const [items, setItems] = useState<ProviderSummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [searchText, setSearchText] = useState(filters.q)

  const [position, setPosition] = useState<LatLng | null>(null)
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)
  const locatingRef = useRef(false)

  // Keep the search box in sync when the URL changes (e.g. back button).
  useEffect(() => setSearchText(filters.q), [filters.q])

  useEffect(() => {
    const controller = new AbortController()
    api
      .getCategories(controller.signal)
      .then(setCategories)
      .catch(() => {
        /* The filter just stays empty; the list still works. */
      })
    return () => controller.abort()
  }, [])

  function update(change: Partial<BrowseFilters>, replace = false) {
    setParams(filtersToParams({ ...filters, ...change }), { replace })
  }

  // "Near me" needs a position: ask the browser once when it's switched on (or the page opens with near=1).
  useEffect(() => {
    if (!filters.near || position || locatingRef.current) return
    locatingRef.current = true
    setLocating(true)
    setGeoError(null)
    getCurrentPosition().then((result) => {
      locatingRef.current = false
      setLocating(false)
      if (result.ok) {
        setPosition(result.position)
      } else {
        setGeoError(result.message)
        setParams(
          (prev) => {
            const next = new URLSearchParams(prev)
            next.delete('near')
            next.delete('radius')
            if (next.get('sort') === 'distance') next.delete('sort')
            return next
          },
          { replace: true },
        )
      }
    })
  }, [filters.near, position, setParams])

  const waitingForPosition = filters.near && !position
  const queryFor = (p: number) => toProviderQuery(filters, position, p, PAGE_SIZE)
  const firstQuery = useMemo(() => toProviderQuery(filters, position, 1, PAGE_SIZE), [filters, position])

  // First page whenever the filters change.
  useEffect(() => {
    if (waitingForPosition) return
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    api
      .getProviders(firstQuery, controller.signal)
      .then((res) => {
        setItems(res.items)
        setTotal(res.total)
        setPage(1)
        setLoading(false)
      })
      .catch((e) => {
        if (isAbortError(e)) return
        setError(errorMessage(e, 'Could not load providers.'))
        setLoading(false)
      })
    return () => controller.abort()
  }, [firstQuery, waitingForPosition, reload])

  async function loadMore() {
    const next = page + 1
    setLoading(true)
    setError(null)
    try {
      const res = await api.getProviders(queryFor(next))
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id))
        return [...prev, ...res.items.filter((p) => !seen.has(p.id))]
      })
      setTotal(res.total)
      setPage(next)
    } catch (e) {
      setError(errorMessage(e, 'Could not load more providers.'))
    } finally {
      setLoading(false)
    }
  }

  function onSearch(e: FormEvent) {
    e.preventDefault()
    update({ q: searchText.trim() })
  }

  function toggleNear() {
    if (filters.near) {
      update({ near: false, sort: filters.sort === 'distance' ? undefined : filters.sort })
    } else {
      setGeoError(null)
      update({ near: true })
    }
  }

  const sort = effectiveSort(filters, filters.near && position !== null)
  const category = categories.find((c) => c.id === filters.categoryId)
  const title = category ? category.name : filters.q ? `Results for “${filters.q}”` : 'All providers'
  const hasMore = items.length < total
  const activeFilters =
    (filters.categoryId !== undefined ? 1 : 0) +
    (filters.kind ? 1 : 0) +
    (filters.type ? 1 : 0) +
    (filters.verifiedOnly ? 1 : 0) +
    (filters.minRating !== undefined ? 1 : 0)
  const busy = loading || waitingForPosition

  return (
    <div className="page providers">
      <h1>{title}</h1>

      <div className="filters card">
        <form className="search" role="search" onSubmit={onSearch}>
          <label htmlFor="list-search" className="visually-hidden">
            Search providers
          </label>
          <input
            id="list-search"
            type="search"
            placeholder="Search by name, area or service"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            enterKeyHint="search"
          />
          <button type="submit" className="btn">
            Search
          </button>
        </form>

        <div className="near-row">
          <button
            type="button"
            className={`btn btn--toggle${filters.near ? ' is-on' : ''}`}
            aria-pressed={filters.near}
            onClick={toggleNear}
          >
            <span aria-hidden="true">📍 </span>Near me
          </button>
          {filters.near && (
            <div className="field field--inline">
              <label htmlFor="filter-radius">Within</label>
              <select id="filter-radius" value={filters.radiusKm} onChange={(e) => update({ radiusKm: Number(e.target.value) })}>
                {RADIUS_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r} km
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        {locating && (
          <p className="hint" role="status">
            Finding your location…
          </p>
        )}
        {geoError && (
          <p className="field-error" role="alert">
            {geoError}
          </p>
        )}

        <div className="field field--inline">
          <label htmlFor="filter-sort">Sort by</label>
          <select
            id="filter-sort"
            value={sort}
            onChange={(e) => update({ sort: e.target.value as BrowseFilters['sort'] })}
          >
            {SORT_OPTIONS.filter((s) => !s.needsLocation || filters.near).map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <details className="more-filters" open={activeFilters > 0 || undefined}>
          <summary>
            Filters{activeFilters > 0 && <span className="chip chip--count">{activeFilters} on</span>}
          </summary>
          <div className="filters__row">
            <div className="field field--inline">
              <label htmlFor="filter-category">Category</label>
              <select
                id="filter-category"
                value={filters.categoryId ?? ''}
                onChange={(e) => update({ categoryId: e.target.value ? Number(e.target.value) : undefined })}
              >
                <option value="">All categories</option>
                {KIND_ORDER.map((kind) => {
                  const group = categories.filter((c) => c.kind === kind)
                  if (!group.length) return null
                  return (
                    <optgroup key={kind} label={KIND_LABELS[kind]}>
                      {group.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                  )
                })}
              </select>
            </div>
            <div className="field field--inline">
              <label htmlFor="filter-kind">Kind</label>
              <select
                id="filter-kind"
                value={filters.kind ?? ''}
                onChange={(e) => update({ kind: (e.target.value || undefined) as BrowseFilters['kind'] })}
              >
                <option value="">All kinds</option>
                {KIND_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field field--inline">
              <label htmlFor="filter-type">Shop or skill</label>
              <select
                id="filter-type"
                value={filters.type ?? ''}
                onChange={(e) => update({ type: (e.target.value || undefined) as BrowseFilters['type'] })}
              >
                <option value="">Both</option>
                <option value="shop">Shops (with a place to visit)</option>
                <option value="skill">Skills (they come to you)</option>
              </select>
            </div>
            <div className="field field--inline">
              <label htmlFor="filter-rating">Minimum rating</label>
              <select
                id="filter-rating"
                value={filters.minRating ?? ''}
                onChange={(e) => update({ minRating: e.target.value ? Number(e.target.value) : undefined })}
              >
                <option value="">Any rating</option>
                {MIN_RATING_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}★ and up
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="check">
            <input type="checkbox" checked={filters.verifiedOnly} onChange={(e) => update({ verifiedOnly: e.target.checked })} />
            Verified providers only
          </label>
          {activeFilters > 0 && (
            <button
              type="button"
              className="btn btn--link"
              onClick={() => update({ categoryId: undefined, kind: undefined, type: undefined, verifiedOnly: false, minRating: undefined })}
            >
              Clear filters
            </button>
          )}
        </details>
      </div>

      <div className="results-bar">
        {!busy || items.length > 0 ? (
          <p className="result-count" aria-live="polite">
            {total} {total === 1 ? 'provider' : 'providers'} found
            {filters.near && position ? ` within ${filters.radiusKm} km` : ''}
          </p>
        ) : (
          <span />
        )}
        <div className="segmented" role="group" aria-label="Show results as">
          <button type="button" aria-pressed={filters.view === 'list'} onClick={() => update({ view: 'list' }, true)}>
            List
          </button>
          <button type="button" aria-pressed={filters.view === 'map'} onClick={() => update({ view: 'map' }, true)}>
            Map
          </button>
        </div>
      </div>

      {filters.view === 'map' && !waitingForPosition && (
        <div className="map-panel" role="region" aria-label="Map of results">
          <ResultsMap providers={items} me={filters.near ? position : null} />
          {items.length < total && <p className="hint">The map shows the {items.length} results loaded so far. Use “Load more” below to add more.</p>}
          <p className="hint">Shops show an exact pin. Skill providers show a faint circle: their approximate area.</p>
        </div>
      )}

      {filters.view === 'list' && items.length > 0 && (
        <ul className="provider-list">
          {items.map((p) => (
            <ProviderCard key={p.id} provider={p} />
          ))}
        </ul>
      )}

      {!busy && !error && items.length === 0 && (
        <div className="empty card">
          <p>No providers match yet.</p>
          <p>
            {filters.near ? 'Try a bigger distance, or ' : ''}
            <Link to="/providers">see all providers</Link> or <Link to="/become-provider">list your own service</Link>.
          </p>
        </div>
      )}

      {error && <ErrorMessage message={error} onRetry={items.length ? loadMore : () => setReload((n) => n + 1)} />}
      {loading && !waitingForPosition && <Loading label={items.length ? 'Loading more…' : 'Loading providers…'} />}

      {hasMore && !loading && !error && (
        <button type="button" className="btn btn--ghost btn--block" onClick={loadMore}>
          Load more
        </button>
      )}
    </div>
  )
}
