import { useEffect, useState, type FormEvent } from 'react'
import { api, errorMessage, isAbortError, type Review, type ReviewSort } from '../../api'
import { ReviewItem } from '../../components/ReviewItem'
import { ErrorMessage, Loading } from '../../components/Status'
import { formatDate } from '../../lib'

const PAGE_SIZE = 20
const REPLY_MAX = 1000

function ReplyBox({ review, onChange }: { review: Review; onChange: (r: Review) => void }) {
  const [editing, setEditing] = useState(!review.ownerReply)
  const [text, setText] = useState(review.ownerReply?.text ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fieldId = `reply-${review.id}`

  async function save(e: FormEvent) {
    e.preventDefault()
    const trimmed = text.trim()
    if (trimmed.length < 1 || trimmed.length > REPLY_MAX) {
      setError(`Write a reply of 1 to ${REPLY_MAX} characters.`)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const updated = await api.replyToReview(review.id, trimmed)
      onChange(updated)
      setText(updated.ownerReply?.text ?? trimmed)
      setEditing(false)
    } catch (err) {
      setError(errorMessage(err, 'Could not save your reply.'))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm('Delete your reply?')) return
    setBusy(true)
    setError(null)
    try {
      await api.deleteReply(review.id)
      onChange({ ...review, ownerReply: null })
      setText('')
      setEditing(true)
    } catch (err) {
      setError(errorMessage(err, 'Could not delete your reply.'))
    } finally {
      setBusy(false)
    }
  }

  if (review.ownerReply && !editing) {
    return (
      <div className="owner-reply">
        <p className="owner-reply__label">Your reply</p>
        <p>{review.ownerReply.text}</p>
        <p className="muted small">{formatDate(review.ownerReply.createdAt)}</p>
        <div className="button-row">
          <button type="button" className="btn btn--small btn--ghost" onClick={() => setEditing(true)} disabled={busy}>
            Edit reply
          </button>
          <button type="button" className="btn btn--small btn--danger" onClick={remove} disabled={busy}>
            Delete reply
          </button>
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <form className="reply-form" onSubmit={save} noValidate>
      <div className="field">
        <label htmlFor={fieldId}>{review.ownerReply ? 'Edit your reply' : 'Reply to this review'}</label>
        <textarea id={fieldId} rows={3} maxLength={REPLY_MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder="Thank the customer or answer their concern…" />
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button type="submit" className="btn btn--small" disabled={busy}>
          {busy ? 'Saving…' : review.ownerReply ? 'Save reply' : 'Post reply'}
        </button>
        {review.ownerReply && (
          <button
            type="button"
            className="btn btn--small btn--ghost"
            onClick={() => {
              setText(review.ownerReply?.text ?? '')
              setEditing(false)
              setError(null)
            }}
            disabled={busy}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

export function MerchantReviews({ providerId, onReplyChange }: { providerId: string; onReplyChange?: () => void }) {
  const [reviews, setReviews] = useState<Review[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sort, setSort] = useState<ReviewSort>('newest')
  const [unrepliedOnly, setUnrepliedOnly] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    api
      .getReviews(providerId, { sort, page: 1, pageSize: PAGE_SIZE }, controller.signal)
      .then((res) => {
        setReviews(res.items)
        setTotal(res.total)
        setPage(1)
        setLoading(false)
      })
      .catch((e) => {
        if (isAbortError(e)) return
        setError(errorMessage(e, 'Could not load reviews.'))
        setLoading(false)
      })
    return () => controller.abort()
  }, [providerId, sort])

  async function loadMore() {
    setLoading(true)
    try {
      const res = await api.getReviews(providerId, { sort, page: page + 1, pageSize: PAGE_SIZE })
      setReviews((prev) => [...prev, ...res.items.filter((r) => !prev.some((p) => p.id === r.id))])
      setTotal(res.total)
      setPage(page + 1)
    } catch (e) {
      setError(errorMessage(e, 'Could not load more reviews.'))
    } finally {
      setLoading(false)
    }
  }

  function replace(updated: Review) {
    setReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
    onReplyChange?.()
  }

  const shown = unrepliedOnly ? reviews.filter((r) => !r.ownerReply) : reviews

  return (
    <section aria-labelledby="merchant-reviews-heading">
      <h2 id="merchant-reviews-heading">Reviews {total > 0 && <span className="muted">({total})</span>}</h2>
      <div className="reviews__controls">
        <div className="field field--inline">
          <label htmlFor="merchant-review-sort">Sort</label>
          <select id="merchant-review-sort" value={sort} onChange={(e) => setSort(e.target.value as ReviewSort)}>
            <option value="newest">Newest</option>
            <option value="lowest">Lowest rating</option>
            <option value="highest">Highest rating</option>
          </select>
        </div>
        <label className="check">
          <input type="checkbox" checked={unrepliedOnly} onChange={(e) => setUnrepliedOnly(e.target.checked)} />
          Needs a reply
        </label>
      </div>
      {!loading && !error && shown.length === 0 && (
        <p className="muted">{unrepliedOnly ? "You've replied to every review loaded. Nice!" : 'No reviews yet. Share your page with happy customers.'}</p>
      )}
      <ul className="review-list">
        {shown.map((r) => (
          <ReviewItem key={r.id} review={r} hideReply>
            <ReplyBox review={r} onChange={replace} />
          </ReviewItem>
        ))}
      </ul>
      {error && <ErrorMessage message={error} />}
      {loading && <Loading label="Loading reviews…" />}
      {reviews.length < total && !loading && (
        <button type="button" className="btn btn--ghost btn--block" onClick={loadMore}>
          Load more reviews
        </button>
      )}
    </section>
  )
}
