import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  api,
  ApiError,
  errorMessage,
  isAbortError,
  type ProviderDetail,
  type Review,
  type ReviewInput,
  type ReviewSort,
} from '../api'
import { useAuth } from '../auth/context'
import { Avatar } from '../components/Avatar'
import { TypeTag, VerifiedBadge } from '../components/Badges'
import { ImageStrip } from '../components/Lightbox'
import { ProviderLocationMap } from '../components/map'
import { RatingBreakdown } from '../components/RatingBreakdown'
import { ReviewForm } from '../components/ReviewForm'
import { ReviewItem } from '../components/ReviewItem'
import { StarRating } from '../components/StarRating'
import { ErrorMessage, Loading } from '../components/Status'
import { formatDate, loginPath } from '../lib'

const REVIEWS_PAGE_SIZE = 10

function reviewErrorMessage(err: unknown, setAlreadyReviewed: (v: boolean) => void): string {
  if (err instanceof ApiError && err.status === 409) {
    setAlreadyReviewed(true)
    return 'You have already reviewed this provider.'
  }
  if (err instanceof ApiError && err.status === 400) {
    const fields = err.fieldErrors
    const first = fields.comment || fields.rating || fields.imageUrls || Object.values(fields)[0]
    return first ?? "You can't review your own listing."
  }
  if (err instanceof ApiError && err.status === 401) return 'Your session has ended. Please sign in again.'
  return errorMessage(err, 'Could not save your review.')
}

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
    // token: isMine depends on who is signed in.
  }, [loadProvider, reload, token])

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
  const [reviewSort, setReviewSort] = useState<ReviewSort>('newest')
  const [withImages, setWithImages] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({})

  useEffect(() => {
    const controller = new AbortController()
    setReviewsLoading(true)
    setReviewsError(null)
    api
      .getReviews(id, { sort: reviewSort, withImages, page: 1, pageSize: REVIEWS_PAGE_SIZE }, controller.signal)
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
  }, [id, token, reload, reviewSort, withImages])

  async function loadMoreReviews() {
    const next = reviewsPage + 1
    setReviewsLoading(true)
    setReviewsError(null)
    try {
      const res = await api.getReviews(id, { sort: reviewSort, withImages, page: next, pageSize: REVIEWS_PAGE_SIZE })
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

  async function reportReview(review: Review) {
    if (!token) {
      navigate(loginPath(`/providers/${id}`))
      return
    }
    const reason = window.prompt('Why are you reporting this review? (3 to 500 characters)')
    if (reason === null) return
    const trimmed = reason.trim()
    const note = (text: string) => setReportNotes((n) => ({ ...n, [review.id]: text }))
    if (trimmed.length < 3 || trimmed.length > 500) {
      note('Please give a reason of 3 to 500 characters.')
      return
    }
    try {
      await api.reportReview(review.id, trimmed)
      note("Thanks for reporting. Our team will take a look.")
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) note('You have already reported this review.')
      else note(errorMessage(e, 'Could not send the report.'))
    }
  }

  async function saveEdit(review: Review, input: ReviewInput): Promise<string | null> {
    try {
      const updated = await api.updateReview(review.id, { ...input, imageUrls: input.imageUrls ?? [] })
      setReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      setEditingId(null)
      setReviewNotice('Your review was updated.')
      loadProvider()
      return null
    } catch (err) {
      return reviewErrorMessage(err, setAlreadyReviewed)
    }
  }

  // ---------- Review form ----------
  const [reviewNotice, setReviewNotice] = useState<string | null>(null)
  const [alreadyReviewed, setAlreadyReviewed] = useState(false)
  const reviewSectionRef = useRef<HTMLElement>(null)

  const isOwnListing = Boolean(provider?.isMine || (user?.providerId && user.providerId === id))
  const hasMyReview = reviews.some((r) => r.isMine)

  async function submitReview(input: ReviewInput): Promise<string | null> {
    setReviewNotice(null)
    try {
      const created = await api.createReview(id, input)
      setReviews((prev) => [created, ...prev.filter((r) => r.id !== created.id)])
      setReviewsTotal((t) => t + 1)
      setReviewNotice('Thanks! Your review has been posted.')
      loadProvider()
      return null
    } catch (err) {
      return reviewErrorMessage(err, setAlreadyReviewed)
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
  const images = provider.images ?? []
  const galleryTitle = provider.categoryKind === 'craft' ? 'Works' : provider.type === 'shop' ? 'Shop photos' : 'Photos'
  const breakdown = provider.ratingBreakdown
  const approx = provider.location?.approximate ?? provider.type === 'skill'

  return (
    <div className="page provider-detail">
      <nav aria-label="Breadcrumb" className="breadcrumb">
        <Link to={`/providers?categoryId=${provider.categoryId}`}>← {provider.categoryName}</Link>
      </nav>

      {provider.isMine && (
        <p className="alert alert--info">
          This is your listing. <Link to="/merchant">Open the merchant panel</Link> to edit it, add photos or reply to reviews.
        </p>
      )}

      <article className="card provider-hero">
        <div className="provider-hero__top">
          <Avatar name={provider.name} imageUrl={provider.profileImageUrl} size="lg" />
          <div>
            <h1>{provider.name}</h1>
            <p className="provider-card__badges">
              {provider.type && <TypeTag type={provider.type} />}
              {provider.isVerified && <VerifiedBadge />}
            </p>
          </div>
        </div>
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
              <button type="button" className="btn btn--call btn--block" onClick={revealPhone} disabled={phoneLoading}>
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

      {images.length > 0 && (
        <section className="card" aria-labelledby="gallery-heading">
          <h2 id="gallery-heading">{galleryTitle}</h2>
          <ImageStrip images={images} label={galleryTitle} />
        </section>
      )}

      {provider.location && (
        <section className="card" aria-labelledby="location-heading">
          <h2 id="location-heading">Location</h2>
          {provider.type === 'shop' && provider.address && <p className="address">{provider.address}</p>}
          <div role="region" aria-label={approx ? 'Map showing the approximate area' : 'Map showing the shop'}>
            <ProviderLocationMap location={provider.location} name={provider.name} />
          </div>
          {approx ? (
            <p className="hint">This provider shares a skill, so only an approximate area (about 1 km) is shown. Call to arrange a visit.</p>
          ) : (
            <a
              className="btn btn--ghost btn--small"
              href={`https://www.openstreetmap.org/?mlat=${provider.location.lat}&mlon=${provider.location.lng}#map=17/${provider.location.lat}/${provider.location.lng}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open in OpenStreetMap
            </a>
          )}
        </section>
      )}

      <section className="card rating-summary" aria-labelledby="rating-heading">
        <h2 id="rating-heading">Ratings</h2>
        {provider.reviewCount > 0 ? (
          <div className="rating-summary__grid">
            <div className="rating-summary__body">
              <span className="rating-summary__big">{provider.averageRating.toFixed(1)}</span>
              <div>
                <StarRating value={provider.averageRating} size="lg" />
                <p className="muted">
                  Based on {provider.reviewCount} {provider.reviewCount === 1 ? 'review' : 'reviews'}
                </p>
              </div>
            </div>
            {breakdown && <RatingBreakdown breakdown={breakdown} />}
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
          <p className="muted">You have already reviewed this provider. Thank you! You can edit your review below.</p>
        ) : alreadyReviewed ? (
          <p className="field-error" role="alert">
            You have already reviewed this provider.
          </p>
        ) : (
          <ReviewForm submitLabel="Post review" busyLabel="Posting…" onSubmit={submitReview} />
        )}
      </section>

      <section className="reviews" aria-labelledby="reviews-heading">
        <h2 id="reviews-heading">
          Reviews {reviewsTotal > 0 && <span className="muted">({reviewsTotal})</span>}
        </h2>
        <div className="reviews__controls">
          <div className="field field--inline">
            <label htmlFor="review-sort">Sort reviews</label>
            <select id="review-sort" value={reviewSort} onChange={(e) => setReviewSort(e.target.value as ReviewSort)}>
              <option value="newest">Newest</option>
              <option value="highest">Highest rating</option>
              <option value="lowest">Lowest rating</option>
            </select>
          </div>
          <label className="check">
            <input type="checkbox" checked={withImages} onChange={(e) => setWithImages(e.target.checked)} />
            With photos only
          </label>
        </div>
        {reviews.length === 0 && !reviewsLoading && !reviewsError && (
          <p className="muted">{withImages ? 'No reviews with photos yet.' : 'No reviews yet.'}</p>
        )}
        <ul className="review-list">
          {reviews.map((r) =>
            editingId === r.id ? (
              <li key={r.id} className="card review">
                <h3>Edit your review</h3>
                <ReviewForm
                  idPrefix={`edit-${r.id}`}
                  initial={{ rating: r.rating, comment: r.comment ?? '', imageUrls: r.imageUrls ?? [] }}
                  submitLabel="Save changes"
                  onSubmit={(input) => saveEdit(r, input)}
                  onCancel={() => setEditingId(null)}
                />
              </li>
            ) : (
              <ReviewItem
                key={r.id}
                review={r}
                actions={
                  r.isMine ? (
                    <>
                      <button type="button" className="btn btn--small btn--ghost" aria-label="Edit your review" onClick={() => setEditingId(r.id)}>
                        Edit
                      </button>
                      <button type="button" className="btn btn--small btn--danger" aria-label="Delete your review" onClick={() => deleteReview(r)}>
                        Delete
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--link btn--small"
                      aria-label={`Report review by ${r.authorName}`}
                      onClick={() => reportReview(r)}
                      disabled={Boolean(reportNotes[r.id]?.startsWith('Thanks'))}
                    >
                      Report
                    </button>
                  )
                }
              >
                {reportNotes[r.id] && (
                  <p className="hint" role="status">
                    {reportNotes[r.id]}
                  </p>
                )}
              </ReviewItem>
            ),
          )}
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
