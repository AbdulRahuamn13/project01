import { useEffect, useState } from 'react'
import { api, errorMessage, isAbortError, type AdminStats } from '../../api'
import { ErrorMessage, Loading } from '../../components/Status'

const LABELS: { key: keyof AdminStats; label: string }[] = [
  { key: 'users', label: 'Users' },
  { key: 'providers', label: 'Providers' },
  { key: 'verifiedProviders', label: 'Verified providers' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'pendingVerifications', label: 'Verification requests waiting' },
  { key: 'openReports', label: 'Open reports' },
]

export function AdminOverview({ onStats }: { onStats?: (s: AdminStats) => void }) {
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    api.admin
      .getStats(controller.signal)
      .then((s) => {
        setError(null)
        setStats(s)
        onStats?.(s)
      })
      .catch((e) => {
        if (!isAbortError(e)) setError(errorMessage(e, 'Could not load the numbers.'))
      })
    return () => controller.abort()
  }, [reload, onStats])

  if (error) return <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />
  if (!stats) return <Loading label="Loading numbers…" />
  return (
    <section aria-labelledby="admin-overview-heading">
      <h2 id="admin-overview-heading">Overview</h2>
      <ul className="stat-grid">
        {LABELS.map(({ key, label }) => (
          <li key={key} className={`stat${(key === 'pendingVerifications' || key === 'openReports') && stats[key] > 0 ? ' stat--attention' : ''}`}>
            <span className="stat__value">{stats[key]}</span>
            <span className="stat__label">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
