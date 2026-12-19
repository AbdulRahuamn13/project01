import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, errorMessage, isAbortError, type VerificationRequest } from '../../api'
import { VerifiedBadge } from '../../components/Badges'
import { ImagePicker } from '../../components/ImagePicker'
import { ImageStrip } from '../../components/Lightbox'
import { ErrorMessage, Loading } from '../../components/Status'
import { formatDate } from '../../lib'

const STATUS_LABEL: Record<VerificationRequest['status'], string> = {
  pending: 'Waiting for review',
  approved: 'Approved',
  rejected: 'Not approved',
}

export function MerchantVerification({ providerId, isVerified, onChange }: { providerId: string; isVerified: boolean; onChange?: () => void }) {
  const [requests, setRequests] = useState<VerificationRequest[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [evidence, setEvidence] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    api
      .getVerificationRequests(providerId, controller.signal)
      .then(setRequests)
      .catch((e) => {
        if (!isAbortError(e)) setLoadError(errorMessage(e, 'Could not load your verification requests.'))
      })
    return () => controller.abort()
  }, [providerId])

  const pending = requests?.some((r) => r.status === 'pending') ?? false

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (evidence.length < 1) {
      setError('Add at least one photo as proof (for example a shop licence, ID card or a photo of your work).')
      return
    }
    if (message.length > 1000) {
      setError('Keep the message under 1000 characters.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const created = await api.requestVerification(providerId, message.trim(), evidence)
      setRequests((prev) => [created, ...(prev ?? [])])
      setMessage('')
      setEvidence([])
      onChange?.()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setError('You already have a request waiting, or you are already verified.')
      else setError(errorMessage(err, 'Could not send your request.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="verification-heading">
      <h2 id="verification-heading">Verification</h2>
      <p className="verification-status">
        Status:{' '}
        {isVerified ? (
          <VerifiedBadge />
        ) : pending ? (
          <span className="badge badge--pending">Pending review</span>
        ) : (
          <span className="badge badge--muted">Not verified</span>
        )}
      </p>
      <p className="muted">
        Verified providers get a ✔ badge and show up higher in search. Our team checks your proof before approving.
      </p>

      {loadError && <ErrorMessage message={loadError} />}
      {!requests && !loadError && <Loading label="Loading…" />}

      {requests && !isVerified && !pending && (
        <form className="card card--inset" onSubmit={submit} noValidate>
          <h3>Request verification</h3>
          <div className="field">
            <label htmlFor="verify-message">Message to our team (optional)</label>
            <textarea
              id="verify-message"
              rows={3}
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g. I've run this shop since 2015. Licence photo attached."
            />
          </div>
          <ImagePicker
            label="Proof photos"
            hint="1 to 5 photos: shop licence, ID, certificates or your work."
            value={evidence}
            onChange={setEvidence}
            max={5}
            onBusyChange={setUploading}
          />
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn" disabled={busy || uploading}>
            {busy ? 'Sending…' : 'Send request'}
          </button>
        </form>
      )}

      {requests && requests.length > 0 && (
        <>
          <h3>Your requests</h3>
          <ul className="plain-list">
            {requests.map((r) => (
              <li key={r.id} className="card card--inset">
                <p>
                  <span className={`badge badge--${r.status}`}>{STATUS_LABEL[r.status]}</span>{' '}
                  <span className="muted small">Sent {formatDate(r.createdAt)}</span>
                  {r.decidedAt && <span className="muted small"> · decided {formatDate(r.decidedAt)}</span>}
                </p>
                {r.message && <p>{r.message}</p>}
                <ImageStrip images={r.evidenceUrls.map((url) => ({ url }))} label="Proof photos" size="sm" />
                {r.adminNote && (
                  <p className="owner-reply">
                    <span className="owner-reply__label">Note from our team</span>
                    <br />
                    {r.adminNote}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
