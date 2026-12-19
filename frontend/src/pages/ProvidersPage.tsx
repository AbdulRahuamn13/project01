import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  api,
  errorMessage,
  isAbortError,
  type Category,
  type ProviderSort,
  type ProviderSummary,
} from '../api'
import { ProviderCard } from '../components/ProviderCard'
import { ErrorMessage, Loading } from '../components/Status'

const PAGE_SIZE = 20
const SORTS: { value: ProviderSort; label: string }[] = [
  { value: 'rating', label: 'Top rated' },
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'Name (A–Z)' },
]

function parseSort(value: string | null): ProviderSort {
  return value === 'newest' || value === 'name' ? value : 'rating'
}

export function ProvidersPage() {
  const [params, setParams] = useSearchParams()
  const categoryIdRaw = params.get('categoryId')
  const categoryId = categoryIdRaw && /^\d+$/.test(categoryIdRaw) ? Number(categoryIdRaw) : undefined
  const q = params.get('q') ?? ''
  const sort = parseSort(params.get('sort'))

  const [categories, setCategories] = useState<Category[]>([])
  const [items, setItems] = useState<ProviderSummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [searchText, setSearchText] = useState(q)

  // Keep the search box in sync when the URL changes (e.g. back button).
  useEffect(() => setSearchText(q), [q])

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

  // First page whenever the filters change.
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    api
      .getProviders({ categoryId, q: q || undefined, sort, page: 1, pageSize: PAGE_SIZE }, controller.signal)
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
  }, [categoryId, q, sort, reload])

  async function loadMore() {
    const next = page + 1
    setLoading(true)
    setError(null)
    try {
      const res = await api.getProviders({ categoryId, q: q || undefined, sort, page: next, pageSize: PAGE_SIZE })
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

  function updateParam(key: string, value: string | undefined) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
  }

  function onSearch(e: FormEvent) {
    e.preventDefault()
    updateParam('q', searchText.trim() || undefined)
  }

  const category = categories.find((c) => c.id === categoryId)
  const title = category ? category.name : q ? `Results for “${q}”` : 'All providers'
  const hasMore = items.length < total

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
        <div className="filters__row">
          <div className="field field--inline">
            <label htmlFor="filter-category">Category</label>
            <select
              id="filter-category"
              value={categoryId ?? ''}
              onChange={(e) => updateParam('categoryId', e.target.value || undefined)}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field field--inline">
            <label htmlFor="filter-sort">Sort by</label>
            <select
              id="filter-sort"
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value === 'rating' ? undefined : e.target.value)}
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!loading || items.length > 0 ? (
        <p className="result-count" aria-live="polite">
          {total} {total === 1 ? 'provider' : 'providers'} found
        </p>
      ) : null}

      {items.length > 0 && (
        <ul className="provider-list">
          {items.map((p) => (
            <ProviderCard key={p.id} provider={p} />
          ))}
        </ul>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="empty card">
          <p>No providers match yet.</p>
          <p>
            <Link to="/providers">See all providers</Link> or <Link to="/become-provider">list your own service</Link>.
          </p>
        </div>
      )}

      {error && <ErrorMessage message={error} onRetry={items.length ? loadMore : () => setReload((n) => n + 1)} />}
      {loading && <Loading label={items.length ? 'Loading more…' : 'Loading providers…'} />}

      {hasMore && !loading && !error && (
        <button type="button" className="btn btn--ghost btn--block" onClick={loadMore}>
          Load more
        </button>
      )}
    </div>
  )
}
