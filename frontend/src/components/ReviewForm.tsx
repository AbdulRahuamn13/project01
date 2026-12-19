import { useState, type FormEvent } from 'react'
import type { ReviewInput } from '../api'
import { ImagePicker } from './ImagePicker'
import { StarInput } from './StarInput'

export const COMMENT_MAX = 1000
export const REVIEW_PHOTOS_MAX = 4

interface ReviewFormProps {
  initial?: { rating: number; comment: string; imageUrls: string[] }
  submitLabel: string
  busyLabel?: string
  /** Resolve with an error message to show, or null when it worked. */
  onSubmit: (input: ReviewInput) => Promise<string | null>
  onCancel?: () => void
  idPrefix?: string
}

export function ReviewForm({ initial, submitLabel, busyLabel = 'Saving…', onSubmit, onCancel, idPrefix = 'review' }: ReviewFormProps) {
  const [rating, setRating] = useState(initial?.rating ?? 0)
  const [comment, setComment] = useState(initial?.comment ?? '')
  const [imageUrls, setImageUrls] = useState<string[]>(initial?.imageUrls ?? [])
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (rating < 1 || rating > 5) {
      setError('Please choose a rating from 1 to 5 stars.')
      return
    }
    setSubmitting(true)
    setError(null)
    const trimmed = comment.trim()
    const input: ReviewInput = { rating, comment: trimmed || undefined }
    if (imageUrls.length) input.imageUrls = imageUrls
    const problem = await onSubmit(input)
    setSubmitting(false)
    if (problem) {
      setError(problem)
    } else if (!initial) {
      setRating(0)
      setComment('')
      setImageUrls([])
    }
  }

  return (
    <form onSubmit={submit} noValidate className="review-form">
      <StarInput value={rating} onChange={setRating} name={`${idPrefix}-rating`} />
      <div className="field">
        <label htmlFor={`${idPrefix}-comment`}>Comment (optional)</label>
        <textarea
          id={`${idPrefix}-comment`}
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
      <ImagePicker
        label="Photos (optional)"
        hint={`Up to ${REVIEW_PHOTOS_MAX} photos · JPEG, PNG or WebP · 5 MB each`}
        value={imageUrls}
        onChange={setImageUrls}
        max={REVIEW_PHOTOS_MAX}
        onBusyChange={setUploading}
      />
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button type="submit" className="btn" disabled={submitting || uploading}>
          {submitting ? busyLabel : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={submitting}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
