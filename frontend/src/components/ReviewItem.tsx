import type { ReactNode } from 'react'
import type { Review } from '../api'
import { formatDate } from '../lib'
import { Avatar } from './Avatar'
import { ImageStrip } from './Lightbox'
import { StarRating } from './StarRating'

interface ReviewItemProps {
  review: Review
  /** Buttons shown in the footer (delete, edit, report…). */
  actions?: ReactNode
  /** Rendered under the review, e.g. the owner's reply editor. */
  children?: ReactNode
  /** Hide the owner's reply (when `children` shows its own editor). */
  hideReply?: boolean
}

export function ReviewItem({ review: r, actions, children, hideReply }: ReviewItemProps) {
  return (
    <li className="card review">
      <div className="review__head">
        <span className="review__author">
          <Avatar name={r.authorName} imageUrl={r.authorImageUrl} size="sm" />
          {r.authorName}
          {r.isMine && <span className="chip chip--mine">You</span>}
        </span>
        <StarRating value={r.rating} />
      </div>
      {r.comment && <p className="review__comment">{r.comment}</p>}
      <ImageStrip images={(r.imageUrls ?? []).map((url) => ({ url }))} label={`Photos from ${r.authorName}`} size="sm" />
      {!hideReply && r.ownerReply && (
        <div className="owner-reply">
          <p className="owner-reply__label">Reply from the provider</p>
          <p>{r.ownerReply.text}</p>
          <time dateTime={r.ownerReply.createdAt} className="muted small">
            {formatDate(r.ownerReply.createdAt)}
          </time>
        </div>
      )}
      {children}
      <div className="review__foot">
        <span className="muted small">
          <time dateTime={r.createdAt}>{formatDate(r.createdAt)}</time>
          {r.updatedAt && ' · edited'}
        </span>
        {actions && <span className="review__actions">{actions}</span>}
      </div>
    </li>
  )
}
