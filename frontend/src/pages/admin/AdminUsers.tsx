import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError, errorMessage, isAbortError, type AdminUser } from '../../api'
import { useAuth } from '../../auth/context'
import { ErrorMessage, Loading } from '../../components/Status'
import { formatDate } from '../../lib'

const PAGE_SIZE = 20

export function AdminUsers() {
  const { user: me } = useAuth()
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [items, setItems] = useState<AdminUser[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    api.admin
      .getUsers({ q: search || undefined, page: 1, pageSize: PAGE_SIZE }, controller.signal)
      .then((res) => {
        setItems(res.items)
        setTotal(res.total)
        setPage(1)
        setLoading(false)
      })
      .catch((e) => {
        if (isAbortError(e)) return
        setError(errorMessage(e, 'Could not load users.'))
        setLoading(false)
      })
    return () => controller.abort()
  }, [search, reload])

  async function loadMore() {
    setLoading(true)
    try {
      const res = await api.admin.getUsers({ q: search || undefined, page: page + 1, pageSize: PAGE_SIZE })
      setItems((prev) => [...prev, ...res.items.filter((u) => !prev.some((x) => x.id === u.id))])
      setTotal(res.total)
      setPage(page + 1)
    } catch (e) {
      setError(errorMessage(e, 'Could not load more.'))
    } finally {
      setLoading(false)
    }
  }

  async function toggleAdmin(u: AdminUser) {
    const role = u.role === 'admin' ? 'user' : 'admin'
    const who = u.name || u.phone
    if (!window.confirm(role === 'admin' ? `Make ${who} an admin? Admins can change everything.` : `Remove admin rights from ${who}?`)) return
    setBusyId(u.id)
    setError(null)
    try {
      const updated = await api.admin.setUserRole(u.id, role)
      setItems((prev) => prev.map((x) => (x.id === u.id ? updated : x)))
      setNotice(`${who} is now ${updated.role === 'admin' ? 'an admin' : 'a regular user'}.`)
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) setError(errorMessage(e, "You can't remove your own admin role."))
      else setError(errorMessage(e, 'Could not change the role.'))
    } finally {
      setBusyId(null)
    }
  }

  function onSearch(e: FormEvent) {
    e.preventDefault()
    setSearch(q.trim())
  }

  return (
    <section aria-labelledby="admin-users-heading">
      <h2 id="admin-users-heading">Users</h2>
      <form className="search" role="search" onSubmit={onSearch}>
        <label htmlFor="admin-user-search" className="visually-hidden">
          Search users
        </label>
        <input id="admin-user-search" type="search" placeholder="Name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="btn">
          Search
        </button>
      </form>
      {notice && (
        <p className="alert alert--success" role="status">
          {notice}
        </p>
      )}
      {error && <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />}
      <p className="result-count">{total} {total === 1 ? 'user' : 'users'}</p>
      <ul className="plain-list">
        {items.map((u) => {
          const isMe = u.id === me?.id
          return (
            <li key={u.id} className="card admin-row">
              <div>
                <p className="admin-row__title">
                  {u.name || 'No name'} {u.role === 'admin' && <span className="badge badge--admin">Admin</span>} {isMe && <span className="chip chip--mine">You</span>}
                </p>
                <p className="muted small">
                  {u.phone} · joined {formatDate(u.createdAt)}
                  {u.providerId && (
                    <>
                      {' · '}
                      <Link to={`/providers/${u.providerId}`}>listing</Link>
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                className={`btn btn--small ${u.role === 'admin' ? 'btn--danger' : 'btn--ghost'}`}
                disabled={busyId === u.id || (isMe && u.role === 'admin')}
                onClick={() => toggleAdmin(u)}
                title={isMe && u.role === 'admin' ? "You can't remove your own admin role" : undefined}
              >
                {u.role === 'admin' ? 'Remove admin' : 'Make admin'}
              </button>
            </li>
          )
        })}
      </ul>
      {!loading && items.length === 0 && !error && <p className="muted">No users found.</p>}
      {loading && <Loading label="Loading users…" />}
      {items.length < total && !loading && (
        <button type="button" className="btn btn--ghost btn--block" onClick={loadMore}>
          Load more
        </button>
      )}
    </section>
  )
}
