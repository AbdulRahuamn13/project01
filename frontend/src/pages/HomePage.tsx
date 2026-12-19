import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, errorMessage, isAbortError, KIND_LABELS, KIND_ORDER, type Category } from '../api'
import { ErrorMessage, Loading } from '../components/Status'

const KIND_ICONS: Record<Category['kind'], string> = {
  service: '🔧',
  shop: '🛍️',
  craft: '🎨',
}

export function HomePage() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    api
      .getCategories(controller.signal)
      .then(setCategories)
      .catch((e) => {
        if (!isAbortError(e)) setError(errorMessage(e, 'Could not load categories.'))
      })
    return () => controller.abort()
  }, [reload])

  function onSearch(e: FormEvent) {
    e.preventDefault()
    const term = q.trim()
    navigate(term ? `/providers?q=${encodeURIComponent(term)}` : '/providers')
  }

  return (
    <div className="page home">
      <section className="hero">
        <h1>Find trusted help nearby</h1>
        <p className="hero__lead">Plumbers, electricians, local shops and craftspeople in your area.</p>
        <form className="search" role="search" onSubmit={onSearch}>
          <label htmlFor="home-search" className="visually-hidden">
            Search providers
          </label>
          <input
            id="home-search"
            type="search"
            placeholder="Search by name, area or service"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            enterKeyHint="search"
          />
          <button type="submit" className="btn">
            Search
          </button>
        </form>
        <Link to="/providers?near=1" className="btn btn--ghost-light hero__near">
          <span aria-hidden="true">📍 </span>Show providers near me
        </Link>
      </section>

      {error && <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />}
      {!categories && !error && <Loading label="Loading categories…" />}

      {categories && categories.length === 0 && (
        <p className="empty">No categories yet.</p>
      )}

      {categories &&
        KIND_ORDER.map((kind) => {
          const group = categories.filter((c) => c.kind === kind)
          if (group.length === 0) return null
          return (
            <section key={kind} className="category-group" aria-labelledby={`kind-${kind}`}>
              <h2 id={`kind-${kind}`}>
                <span aria-hidden="true">{KIND_ICONS[kind]} </span>
                {KIND_LABELS[kind]}
              </h2>
              <ul className="category-grid">
                {group.map((c) => (
                  <li key={c.id}>
                    <Link to={`/providers?categoryId=${c.id}`} className="category-tile">
                      <span className="category-tile__name">{c.name}</span>
                      <span className="category-tile__count">
                        {c.providerCount} {c.providerCount === 1 ? 'provider' : 'providers'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}

      <section className="cta card">
        <h2>Do you run a shop or offer a service?</h2>
        <p>Get found by people in your area. It's free.</p>
        <Link to="/become-provider" className="btn">
          List your service
        </Link>
      </section>
    </div>
  )
}
