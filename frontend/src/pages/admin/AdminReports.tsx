import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage, isAbortError, type Report } from '../../api'
import { ImageStrip } from '../../components/Lightbox'
import { StarRating } from '../../components/StarRating'
import { ErrorMessage, Loading } from '../../components/Status'
import { formatDate } from '../../lib'

export function AdminReports({ onChange }: { onChange?: () => void }) {
  const [status, setStatus] = useState<'open' | 'resolved'>('open')
  const [items, setItems] = useState<Report[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setItems(null)
    setError(null)
    api.admin
      .getReports(status, controller.signal)
      .then(setItems)
      .catch((e) => {
        if (!isAbortError(e)) setError(errorMessage(e, 'Could not load reports.'))
      })
    return () => controller.abort()
  }, [status, reload])

  async function resolve(report: Report, action: 'hide_review' | 'dismiss') {
    if (action === 'hide_review' && !window.confirm('Hide this review? It will no longer show or count in ratings.')) return
    setBusyId(report.id)
    setError(null)
    try {
      await api.admin.resolveReport(report.id, action)
      // Hiding resolves every open report on that review.
      setItems((prev) => (prev ?? []).filter((r) => (action === 'hide_review' ? r.reviewId !== report.reviewId : r.id !== report.id)))
      setNotice(action === 'hide_review' ? 'Review hidden.' : 'Report dismissed.')
      onChange?.()
    } catch (e) {
      setError(errorMessage(e, 'Could not resolve the report.'))
    } finally {
      setBusyId(null)
    }
  }

  async function unhide(report: Report) {
    setBusyId(report.id)
    try {
      await api.admin.setReviewHidden(report.reviewId, false)
      setItems((prev) => (prev ?? []).map((r) => (r.reviewId === report.reviewId ? { ...r, reviewHidden: false } : r)))
      setNotice('Review is visible again.')
    } catch (e) {
      setError(errorMessage(e, 'Could not show the review again.'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section aria-labelledby="admin-reports-heading">
      <h2 id="admin-reports-heading">Reported reviews</h2>
      <div className="field field--inline">
        <label htmlFor="report-status">Show</label>
        <select id="report-status" value={status} onChange={(e) => setStatus(e.target.value as 'open' | 'resolved')}>
          <option value="open">Open</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>
      {notice && (
        <p className="alert alert--success" role="status">
          {notice}
        </p>
      )}
      {error && <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />}
      {!items && !error && <Loading label="Loading reports…" />}
      {items && items.length === 0 && <p className="muted">{status === 'open' ? 'No open reports.' : 'None yet.'}</p>}
      {items && items.length > 0 && (
        <ul className="plain-list">
          {items.map((r) => (
            <li key={r.id} className="card">
              <p className="muted small">
                Review of <Link to={`/providers/${r.providerId}`}>{r.providerName}</Link> · reported {formatDate(r.createdAt)} by {r.reporterPhone}
              </p>
              <blockquote className="quoted-review">
                <StarRating value={r.reviewRating} />
                {r.reviewComment ? <p>{r.reviewComment}</p> : <p className="muted">No comment.</p>}
                <ImageStrip images={r.reviewImageUrls.map((url) => ({ url }))} label="Review photos" size="sm" />
                {r.reviewHidden && <span className="badge badge--muted">Hidden</span>}
              </blockquote>
              <p>
                <strong>Reason:</strong> {r.reason}
              </p>
              {r.status === 'open' ? (
                <div className="button-row">
                  <button type="button" className="btn btn--danger" disabled={busyId === r.id} onClick={() => resolve(r, 'hide_review')}>
                    Hide review
                  </button>
                  <button type="button" className="btn btn--ghost" disabled={busyId === r.id} onClick={() => resolve(r, 'dismiss')}>
                    Dismiss
                  </button>
                </div>
              ) : (
                <p>
                  <span className="badge badge--muted">{r.resolution === 'hidden' ? 'Review hidden' : 'Dismissed'}</span>{' '}
                  {r.reviewHidden && (
                    <button type="button" className="btn btn--link btn--small" disabled={busyId === r.id} onClick={() => unhide(r)}>
                      Show review again
                    </button>
                  )}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
