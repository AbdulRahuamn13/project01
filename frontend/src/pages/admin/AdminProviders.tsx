import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage, isAbortError, type AdminProvider, type AdminProviderInput, type Category } from '../../api'
import { Avatar } from '../../components/Avatar'
import { TypeTag, VerifiedBadge } from '../../components/Badges'
import { ProviderForm } from '../../components/ProviderForm'
import { emptyProviderValues } from '../../components/providerFormValues'
import { ErrorMessage, Loading } from '../../components/Status'

const PAGE_SIZE = 20

export function AdminProviders({ onChange }: { onChange?: () => void }) {
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [verified, setVerified] = useState<'' | 'true' | 'false'>('')
  const [items, setItems] = useState<AdminProvider[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [reload, setReload] = useState(0)

  const verifiedFilter = verified === '' ? undefined : verified === 'true'

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    api.admin
      .getProviders({ q: search || undefined, verified: verifiedFilter, page: 1, pageSize: PAGE_SIZE }, controller.signal)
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
  }, [search, verifiedFilter, reload])

  useEffect(() => {
    if (!adding || categories) return
    api
      .getCategories()
      .then(setCategories)
      .catch((e) => setError(errorMessage(e, 'Could not load categories.')))
  }, [adding, categories])

  async function loadMore() {
    setLoading(true)
    try {
      const res = await api.admin.getProviders({ q: search || undefined, verified: verifiedFilter, page: page + 1, pageSize: PAGE_SIZE })
      setItems((prev) => [...prev, ...res.items.filter((p) => !prev.some((x) => x.id === p.id))])
      setTotal(res.total)
      setPage(page + 1)
    } catch (e) {
      setError(errorMessage(e, 'Could not load more.'))
    } finally {
      setLoading(false)
    }
  }

  async function toggleVerified(p: AdminProvider) {
    setBusyId(p.id)
    setError(null)
    try {
      await api.admin.setVerified(p.id, !p.isVerified)
      setItems((prev) => prev.map((x) => (x.id === p.id ? { ...x, isVerified: !p.isVerified } : x)))
      setNotice(`${p.name} is now ${p.isVerified ? 'not verified' : 'verified'}.`)
      onChange?.()
    } catch (e) {
      setError(errorMessage(e, 'Could not change verification.'))
    } finally {
      setBusyId(null)
    }
  }

  async function remove(p: AdminProvider) {
    if (!window.confirm(`Delete “${p.name}”? This removes the listing and its reviews and can't be undone.`)) return
    setBusyId(p.id)
    setError(null)
    try {
      await api.admin.deleteProvider(p.id)
      setItems((prev) => prev.filter((x) => x.id !== p.id))
      setTotal((t) => Math.max(0, t - 1))
      setNotice(`${p.name} was deleted.`)
      onChange?.()
    } catch (e) {
      setError(errorMessage(e, 'Could not delete the provider.'))
    } finally {
      setBusyId(null)
    }
  }

  async function create(input: AdminProviderInput) {
    const created = await api.admin.createProvider(input)
    setAdding(false)
    setNotice(`${created.name} was added.`)
    setReload((n) => n + 1)
    onChange?.()
  }

  function onSearch(e: FormEvent) {
    e.preventDefault()
    setSearch(q.trim())
  }

  return (
    <section aria-labelledby="admin-providers-heading">
      <div className="section-head">
        <h2 id="admin-providers-heading">Providers</h2>
        {!adding && (
          <button type="button" className="btn btn--small" onClick={() => setAdding(true)}>
            Add provider
          </button>
        )}
      </div>

      {adding && (
        <div className="card">
          <h3>Add a provider</h3>
          <p className="muted">Providers you add are verified straight away unless you untick it.</p>
          {!categories ? (
            <Loading label="Loading categories…" />
          ) : (
            <ProviderForm
              categories={categories}
              initial={emptyProviderValues()}
              submitLabel="Add provider"
              onSubmit={create}
              admin
              idPrefix="ap"
              footer={
                <button type="button" className="btn btn--ghost btn--block" onClick={() => setAdding(false)}>
                  Cancel
                </button>
              }
            />
          )}
        </div>
      )}

      <form className="search" role="search" onSubmit={onSearch}>
        <label htmlFor="admin-provider-search" className="visually-hidden">
          Search providers
        </label>
        <input id="admin-provider-search" type="search" placeholder="Name, area or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="btn">
          Search
        </button>
      </form>
      <div className="field field--inline">
        <label htmlFor="admin-verified-filter">Verified</label>
        <select id="admin-verified-filter" value={verified} onChange={(e) => setVerified(e.target.value as '' | 'true' | 'false')}>
          <option value="">All</option>
          <option value="true">Verified only</option>
          <option value="false">Not verified</option>
        </select>
      </div>

      {notice && (
        <p className="alert alert--success" role="status">
          {notice}
        </p>
      )}
      {error && <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />}
      <p className="result-count">{total} {total === 1 ? 'provider' : 'providers'}</p>
      <ul className="plain-list">
        {items.map((p) => (
          <li key={p.id} className="card admin-row">
            <div className="admin-row__main">
              <Avatar name={p.name} imageUrl={p.profileImageUrl} size="sm" />
              <div>
                <Link to={`/providers/${p.id}`} className="admin-row__title">
                  {p.name}
                </Link>
                <p className="provider-card__badges">
                  <span className="chip">{p.categoryName}</span>
                  <TypeTag type={p.type} />
                  {p.isVerified && <VerifiedBadge />}
                </p>
                <p className="muted small">
                  {p.area}
                  {p.ownerPhone ? ` · owner ${p.ownerPhone}` : ' · no owner account'}
                </p>
              </div>
            </div>
            <div className="button-row">
              <button type="button" className="btn btn--small btn--ghost" disabled={busyId === p.id} onClick={() => toggleVerified(p)} aria-label={`${p.isVerified ? 'Remove verified from' : 'Mark verified:'} ${p.name}`}>
                {p.isVerified ? 'Remove verified' : 'Mark verified'}
              </button>
              <button type="button" className="btn btn--small btn--danger" disabled={busyId === p.id} onClick={() => remove(p)} aria-label={`Delete ${p.name}`}>
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
      {!loading && items.length === 0 && !error && <p className="muted">No providers found.</p>}
      {loading && <Loading label="Loading providers…" />}
      {items.length < total && !loading && (
        <button type="button" className="btn btn--ghost btn--block" onClick={loadMore}>
          Load more
        </button>
      )}
    </section>
  )
}
