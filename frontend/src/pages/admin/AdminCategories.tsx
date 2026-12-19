import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, errorMessage, isAbortError, KIND_LABELS, KIND_ORDER, type Category, type CategoryInput, type CategoryKind } from '../../api'
import { ErrorMessage, Loading } from '../../components/Status'

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function CategoryForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  idPrefix,
}: {
  initial: CategoryInput
  submitLabel: string
  onSubmit: (input: CategoryInput) => Promise<void>
  onCancel?: () => void
  idPrefix: string
}) {
  const [name, setName] = useState(initial.name)
  const [slug, setSlug] = useState(initial.slug)
  const [slugTouched, setSlugTouched] = useState(Boolean(initial.slug))
  const [kind, setKind] = useState<CategoryKind>(initial.kind)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const input = { name: name.trim(), slug: slug.trim(), kind }
    if (input.name.length < 2) return setError('Name must be at least 2 characters.')
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(input.slug)) return setError('Slug: lowercase letters, numbers and dashes only (e.g. "mobile-repair").')
    setBusy(true)
    setError(null)
    try {
      await onSubmit(input)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setError('That name or slug is already used.')
      else setError(errorMessage(err, 'Could not save the category.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="category-form">
      <div className="field">
        <label htmlFor={`${idPrefix}-name`}>Name</label>
        <input
          id={`${idPrefix}-name`}
          type="text"
          maxLength={100}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            if (!slugTouched) setSlug(slugify(e.target.value))
          }}
        />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-slug`}>Slug</label>
        <input
          id={`${idPrefix}-slug`}
          type="text"
          maxLength={100}
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value)
            setSlugTouched(true)
          }}
        />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-kind`}>Kind</label>
        <select id={`${idPrefix}-kind`} value={kind} onChange={(e) => setKind(e.target.value as CategoryKind)}>
          {KIND_ORDER.map((k) => (
            <option key={k} value={k}>
              {KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button type="submit" className="btn btn--small" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn--small btn--ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

export function AdminCategories() {
  const [items, setItems] = useState<Category[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    api
      .getCategories(controller.signal)
      .then((c) => {
        setError(null)
        setItems(c)
      })
      .catch((e) => {
        if (!isAbortError(e)) setError(errorMessage(e, 'Could not load categories.'))
      })
    return () => controller.abort()
  }, [reload])

  async function create(input: CategoryInput) {
    const created = await api.admin.createCategory(input)
    setItems((prev) => [...(prev ?? []), created].sort((a, b) => a.name.localeCompare(b.name)))
    setAdding(false)
    setNotice(`Added “${created.name}”.`)
  }

  async function update(id: number, input: CategoryInput) {
    const updated = await api.admin.updateCategory(id, input)
    setItems((prev) => (prev ?? []).map((c) => (c.id === id ? updated : c)).sort((a, b) => a.name.localeCompare(b.name)))
    setEditing(null)
    setNotice(`Saved “${updated.name}”.`)
  }

  return (
    <section aria-labelledby="admin-categories-heading">
      <div className="section-head">
        <h2 id="admin-categories-heading">Categories</h2>
        {!adding && (
          <button type="button" className="btn btn--small" onClick={() => setAdding(true)}>
            Add category
          </button>
        )}
      </div>
      {adding && (
        <div className="card">
          <h3>New category</h3>
          <CategoryForm idPrefix="new-cat" initial={{ name: '', slug: '', kind: 'service' }} submitLabel="Add category" onSubmit={create} onCancel={() => setAdding(false)} />
        </div>
      )}
      {notice && (
        <p className="alert alert--success" role="status">
          {notice}
        </p>
      )}
      {error && <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />}
      {!items && !error && <Loading label="Loading categories…" />}
      {items &&
        KIND_ORDER.map((kind) => {
          const group = items.filter((c) => c.kind === kind)
          if (!group.length) return null
          return (
            <div key={kind}>
              <h3>{KIND_LABELS[kind]}</h3>
              <ul className="plain-list">
                {group.map((c) => (
                  <li key={c.id} className="card admin-row">
                    {editing === c.id ? (
                      <CategoryForm
                        idPrefix={`cat-${c.id}`}
                        initial={{ name: c.name, slug: c.slug, kind: c.kind }}
                        submitLabel="Save"
                        onSubmit={(input) => update(c.id, input)}
                        onCancel={() => setEditing(null)}
                      />
                    ) : (
                      <>
                        <div>
                          <p className="admin-row__title">{c.name}</p>
                          <p className="muted small">
                            {c.slug} · {c.providerCount} {c.providerCount === 1 ? 'provider' : 'providers'}
                          </p>
                        </div>
                        <button type="button" className="btn btn--small btn--ghost" onClick={() => setEditing(c.id)} aria-label={`Edit ${c.name}`}>
                          Edit
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
    </section>
  )
}
