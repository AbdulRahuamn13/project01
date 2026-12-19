import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage, isAbortError, type VerificationRequest, type VerificationStatus } from '../../api'
import { ImageStrip } from '../../components/Lightbox'
import { ErrorMessage, Loading } from '../../components/Status'
import { formatDate } from '../../lib'

function RequestCard({ request, onDecided }: { request: VerificationRequest; onDecided: (r: VerificationRequest) => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const noteId = `note-${request.id}`

  async function decide(approve: boolean) {
    setBusy(true)
    setError(null)
    try {
      onDecided(await api.admin.decideVerification(request.id, approve, note.trim() || undefined))
    } catch (e) {
      setError(errorMessage(e, 'Could not save the decision.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="card">
      <h3>
        <Link to={`/providers/${request.providerId}`}>{request.providerName}</Link>
      </h3>
      <p className="muted small">
        Sent {formatDate(request.createdAt)}
        {request.decidedAt && ` · decided ${formatDate(request.decidedAt)}`}
      </p>
      {request.message ? <p>{request.message}</p> : <p className="muted">No message.</p>}
      <ImageStrip images={request.evidenceUrls.map((url) => ({ url }))} label={`Proof from ${request.providerName}`} />
      {request.status === 'pending' ? (
        <>
          <div className="field">
            <label htmlFor={noteId}>Note to the provider (optional)</label>
            <textarea id={noteId} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <div className="button-row">
            <button type="button" className="btn" onClick={() => decide(true)} disabled={busy} aria-label={`Approve ${request.providerName}`}>
              Approve
            </button>
            <button type="button" className="btn btn--danger" onClick={() => decide(false)} disabled={busy} aria-label={`Reject ${request.providerName}`}>
              Reject
            </button>
          </div>
        </>
      ) : (
        <p>
          <span className={`badge badge--${request.status}`}>{request.status === 'approved' ? 'Approved' : 'Rejected'}</span>
          {request.adminNote && <> · {request.adminNote}</>}
        </p>
      )}
    </li>
  )
}

export function AdminVerifications({ onChange }: { onChange?: () => void }) {
  const [status, setStatus] = useState<VerificationStatus>('pending')
  const [items, setItems] = useState<VerificationRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setItems(null)
    setError(null)
    api.admin
      .getVerificationRequests(status, controller.signal)
      .then(setItems)
      .catch((e) => {
        if (!isAbortError(e)) setError(errorMessage(e, 'Could not load requests.'))
      })
    return () => controller.abort()
  }, [status, reload])

  function decided(r: VerificationRequest) {
    setItems((prev) => (prev ?? []).filter((i) => i.id !== r.id))
    setNotice(`${r.providerName}: ${r.status === 'approved' ? 'approved and marked verified' : 'rejected'}.`)
    onChange?.()
  }

  return (
    <section aria-labelledby="admin-verification-heading">
      <h2 id="admin-verification-heading">Verification requests</h2>
      <div className="field field--inline">
        <label htmlFor="verification-status">Show</label>
        <select id="verification-status" value={status} onChange={(e) => setStatus(e.target.value as VerificationStatus)}>
          <option value="pending">Waiting (oldest first)</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>
      {notice && (
        <p className="alert alert--success" role="status">
          {notice}
        </p>
      )}
      {error && <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />}
      {!items && !error && <Loading label="Loading requests…" />}
      {items && items.length === 0 && <p className="muted">{status === 'pending' ? 'Nothing waiting. All caught up!' : 'None yet.'}</p>}
      {items && items.length > 0 && (
        <ul className="plain-list">
          {items.map((r) => (
            <RequestCard key={r.id} request={r} onDecided={decided} />
          ))}
        </ul>
      )}
    </section>
  )
}
