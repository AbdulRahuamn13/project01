import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, ApiError, errorMessage, isAbortError, type ProviderDetail, type Review } from '../api'
import { useAuth } from '../auth/context'
import { StarInput } from '../components/StarInput'
import { StarRating } from '../components/StarRating'
import { ErrorMessage, Loading } from '../components/Status'
import { formatDate, loginPath } from '../lib'

const REVIEWS_PAGE_SIZE = 10
const COMMENT_MAX = 1000

export function ProviderDetailPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const action = params.get('action')
  const navigate = useNavigate()
  const { token, user } = useAuth()

  const [provider, setProvider] = useState<ProviderDetail | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  const loadProvider = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const p = await api.getProvider(id, signal)
        setProvider(p)
        setNotFound(false)
        setLoadError(null)
      } catch (e) {
        if (isAbortError(e)) return
        if (e instanceof ApiError && (e.status === 404 || e.status === 400)) setNotFound(true)
        else setLoadError(errorMessage(e, 'Could not load this provider.'))
      }
    },
    [id],
  )

  useEffect(() => {
    const controller = new AbortController()
    setProvider(null)
    setNotFound(false)
    setLoadError(null)
    loadProvider(controller.signal)
    return () => controller.abort()
  }, [loadProvider, reload])

  // ---------- Phone ----------
  const [phone, setPhone] = useState<string | null>(null)
  const [phoneLoading, setPhoneLoading] = useState(false)
  const [phoneError, setPhoneError] = useState<string | null>(null)

  useEffect(() => {
    setPhone(null)
    setPhoneError(null)
  }, [id, token])

  const revealPhone = useCallback(async () => {
    if (!token) {
      navigate(loginPath(`/providers/${id}?action=call`))
      return
    }
    setPhoneLoading(true)
    setPhoneError(null)
    try {
      const res = await api.getProviderPhone(id)
      setPhone(res.phone)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setPhoneError('Your session has ended. Please sign in again.')
      } else {
        setPhoneError(errorMessage(e, 'Could not get the number.'))
      }
    } finally {
      setPhoneLoading(false)
    }
  }, [id, navigate, token])

  // ---------- Reviews ----------
  const [reviews, setReviews] = useState<Review[]>([])
  const [reviewsTotal, setReviewsTotal] = useState(0)
  const [reviewsPage, setReviewsPage] = useState(1)
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [reviewsError, setReviewsError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setReviewsLoading(true)
    setReviewsError(null)
    api
      .getReviews(id, 1, REVIEWS_PAGE_SIZE, controller.signal)
      .then((res) => {
        setReviews(res.items)
        setReviewsTotal(res.total)
        setReviewsPage(1)
        setReviewsLoading(false)
      })
      .catch((e) => {
        if (isAbortError(e)) return
        setReviewsError(errorMessage(e, 'Could not load reviews.'))
        setReviewsLoading(false)
      })
    return () => controller.abort()
    // token: isMine depends on who is signed in.
  }, [id, token, reload])

  async function loadMoreReviews() {
    const next = reviewsPage + 1
    setReviewsLoading(true)
    setReviewsError(null)
    try {
      const res = await api.getReviews(id, next, REVIEWS_PAGE_SIZE)
      setReviews((prev) => {
        const seen = new Set(prev.map((r) => r.id))
        return [...prev, ...res.items.filter((r) => !seen.has(r.id))]
      })
      setReviewsTotal(res.total)
      setReviewsPage(next)
    } catch (e) {
      setReviewsError(errorMessage(e, 'Could not load more reviews.'))
    } finally {
      setReviewsLoading(false)
    }
  }

  async function deleteReview(review: Review) {
    if (!window.confirm('Delete your review?')) return
    try {
      await api.deleteReview(review.id)
      setReviews((prev) => prev.filter((r) => r.id !== review.id))
      setReviewsTotal((t) => Math.max(0, t - 1))
      setReviewNotice('Your review was deleted.')
      setAlreadyReviewed(false)
      loadProvider()
    } catch (e) {
      setReviewsError(errorMessage(e, 'Could not delete the review.'))
    }
  }

  // ---------- Review form ----------
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [reviewNotice, setReviewNotice] = useState<string | null>(null)
  const [alreadyReviewed, setAlreadyReviewed] = useState(false)
  const reviewSectionRef = useRef<HTMLElement>(null)

  const isOwnListing = Boolean(user?.providerId && user.providerId === id)
  const hasMyReview = alreadyReviewed || reviews.some((r) => r.isMine)

  async function submitReview(e: FormEvent) {
    e.preventDefault()
    if (!token) {
      navigate(loginPath(`/providers/${id}?action=review`))
      return
    }
    if (rating < 1 || rating > 5) {
      setFormError('Please choose a rating from 1 to 5 stars.')
      return
    }
    setSubmitting(true)
    setFormError(null)
    setReviewNotice(null)
    try {
      const trimmed = comment.trim()
      const created = await api.createReview(id, { rating, comment: trimmed || undefined })
      setReviews((prev) => [created, ...prev.filter((r) => r.id !== created.id)])
      setReviewsTotal((t) => t + 1)
      setRating(0)
      setComment('')
      setReviewNotice('Thanks! Your review has been posted.')
      loadProvider()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setAlreadyReviewed(true)
        setFormError('You have already reviewed this provider.')
      } else if (err instanceof ApiError && err.status === 400) {
        const fields = err.fieldErrors
        const first = fields.comment || fields.rating || Object.values(fields)[0]
        setFormError(first ?? "You can't review your own listing.")
      } else if (err instanceof ApiError && err.status === 401) {
        setFormError('Your session has ended. Please sign in again.')
      } else {
        setFormError(errorMessage(err, 'Could not post your review.'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  // ---------- Resume an action after login (?action=call / ?action=review) ----------
  const handledAction = useRef<string | null>(null)
  useEffect(() => {
    if (!provider || !action || handledAction.current === action) return
    handledAction.current = action
    if (action === 'call' && token) revealPhone()
    if (action === 'review') {
      reviewSectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
      reviewSectionRef.current?.querySelector<HTMLInputElement>('input')?.focus()
    }
    const next = new URLSearchParams(params)
    next.delete('action')
    setParams(next, { replace: true })
  }, [action, provider, token, revealPhone, params, setParams])

  // ---------- Render ----------
  if (notFound) {
    return (
      <div className="page">
        <h1>Provider not found</h1>
        <p>This listing may have been removed.</p>
        <Link to="/providers" className="btn">
          Browse providers
        </Link>
      </div>
    )
  }
  if (loadError) {
    return (
      <div className="page">
        <ErrorMessage message={loadError} onRetry={() => setReload((n) => n + 1)} />
      </div>
    )
  }
  if (!provider) {
    return (
      <div className="page">
        <Loading label="Loading provider…" />
      </div>
    )
  }

  const hasMoreReviews = reviews.length < reviewsTotal

  return (
    <div className="page provider-detail">
      <nav aria-label="Breadcrumb" className="breadcrumb">
        <Link to={`/providers?categoryId=${provider.categoryId}`}>← {provider.categoryName}</Link>
      </nav>

      <article className="card provider-hero">
        <h1>{provider.name}</h1>
        <p className="provider-card__meta">
          <span className="chip">{provider.categoryName}</span>
          <span>
            <span aria-hidden="true">📍 </span>
            {provider.area}
          </span>
        </p>
        <StarRating value={provider.averageRating} count={provider.reviewCount} size="lg" />

        <div className="phone-box">
          {phone ? (
            <a href={`tel:${phone}`} className="btn btn--call btn--block">
              <span aria-hidden="true">📞 </span>Call {phone}
            </a>
          ) : (
            <>
              <p className="phone-box__masked">
                <span className="visually-hidden">Phone: </span>
                {provider.maskedPhone}
              </p>
              <button
                type="button"
                className="btn btn--call btn--block"
                onClick={revealPhone}
                disabled={phoneLoading}
              >
                {phoneLoading ? 'Getting number…' : 'Show number / Call'}
              </button>
              {!token && <p className="hint">You'll be asked to sign in with your phone number first.</p>}
            </>
          )}
          {phoneError && (
            <p className="field-error" role="alert">
              {phoneError}
            </p>
          )}
        </div>

        {provider.description && (
          <section className="provider-description" aria-labelledby="about-heading">
            <h2 id="about-heading">About</h2>
            <p>{provider.description}</p>
          </section>
        )}
        <p className="muted small">Listed since {formatDate(provider.createdAt)}</p>
      </article>

      <section className="card rating-summary" aria-labelledby="rating-heading">
        <h2 id="rating-heading">Ratings</h2>
        {provider.reviewCount > 0 ? (
          <div className="rating-summary__body">
            <span className="rating-summary__big">{provider.averageRating.toFixed(1)}</span>
            <div>
              <StarRating value={provider.averageRating} size="lg" />
              <p className="muted">
                Based on {provider.reviewCount} {provider.reviewCount === 1 ? 'review' : 'reviews'}
              </p>
            </div>
          </div>
        ) : (
          <p className="muted">No reviews yet. Be the first to share your experience.</p>
        )}
      </section>

      <section className="card review-form-section" aria-labelledby="write-review-heading" ref={reviewSectionRef}>
        <h2 id="write-review-heading">Write a review</h2>
        {reviewNotice && (
          <p className="alert alert--success" role="status">
            {reviewNotice}
          </p>
        )}
        {!token ? (
          <>
            <p>Sign in with your phone number to write a review.</p>
            <Link to={loginPath(`/providers/${id}?action=review`)} className="btn">
              Sign in to review
            </Link>
          </>
        ) : isOwnListing ? (
          <p className="muted">This is your listing, so you can't review it.</p>
        ) : hasMyReview ? (
          <p className="muted">You have already reviewed this provider. Thank you!</p>
        ) : (
          <form onSubmit={submitReview} noValidate>
            <StarInput value={rating} onChange={setRating} />
            <div className="field">
              <label htmlFor="review-comment">Comment (optional)</label>
              <textarea
                id="review-comment"
                rows={4}
                maxLength={COMMENT_MAX}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="How was the work, price and timing?"
              />
              <span className="hint">
                {comment.length}/{COMMENT_MAX}
              </span>
            </div>
            {formError && (
              <p className="field-error" role="alert">
                {formError}
              </p>
            )}
            <button type="submit" className="btn" disabled={submitting}>
              {submitting ? 'Posting…' : 'Post review'}
            </button>
          </form>
        )}
        {token && formError && (isOwnListing || hasMyReview) && (
          <p className="field-error" role="alert">
            {formError}
          </p>
        )}
      </section>

      <section className="reviews" aria-labelledby="reviews-heading">
        <h2 id="reviews-heading">
          Reviews {reviewsTotal > 0 && <span className="muted">({reviewsTotal})</span>}
        </h2>
        {reviews.length === 0 && !reviewsLoading && !reviewsError && <p className="muted">No reviews yet.</p>}
        <ul className="review-list">
          {reviews.map((r) => (
            <li key={r.id} className="card review">
              <div className="review__head">
                <StarRating value={r.rating} />
                <span className="review__author">
                  {r.authorName}
                  {r.isMine && <span className="chip chip--mine">You</span>}
                </span>
              </div>
              {r.comment && <p className="review__comment">{r.comment}</p>}
              <div className="review__foot">
                <time dateTime={r.createdAt} className="muted small">
                  {formatDate(r.createdAt)}
                </time>
                {r.isMine && (
                  <button
                    type="button"
                    className="btn btn--small btn--danger"
                    aria-label="Delete your review"
                    onClick={() => deleteReview(r)}
                  >
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {reviewsError && <ErrorMessage message={reviewsError} />}
        {reviewsLoading && <Loading label="Loading reviews…" />}
        {hasMoreReviews && !reviewsLoading && (
          <button type="button" className="btn btn--ghost btn--block" onClick={loadMoreReviews}>
            Load more reviews
          </button>
        )}
      </section>
    </div>
  )
}
