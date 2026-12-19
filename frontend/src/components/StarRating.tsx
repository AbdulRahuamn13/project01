interface StarRatingProps {
  /** Average rating, 0–5. 0 with count 0 means "no reviews". */
  value: number
  count?: number
  size?: 'sm' | 'lg'
}

/** Read-only star display: ★★★★☆ 4.5 (12) */
export function StarRating({ value, count, size = 'sm' }: StarRatingProps) {
  if (count === 0) {
    return <span className={`stars stars--${size} stars--empty`}>No reviews yet</span>
  }
  const clamped = Math.max(0, Math.min(5, value))
  const rounded = Math.round(clamped * 10) / 10
  const percent = (clamped / 5) * 100
  const label =
    `Rated ${rounded.toFixed(1)} out of 5` +
    (count !== undefined ? `, ${count} ${count === 1 ? 'review' : 'reviews'}` : '')

  return (
    <span className={`stars stars--${size}`} role="img" aria-label={label}>
      <span className="stars__track" aria-hidden="true">
        ★★★★★
        <span className="stars__fill" style={{ width: `${percent}%` }}>
          ★★★★★
        </span>
      </span>
      <span className="stars__value" aria-hidden="true">
        {rounded.toFixed(1)}
      </span>
      {count !== undefined && (
        <span className="stars__count" aria-hidden="true">
          ({count})
        </span>
      )}
    </span>
  )
}
