import type { RatingBreakdown as Breakdown } from '../api'

/** Five bars, 5★ at the top. */
export function RatingBreakdown({ breakdown }: { breakdown: Breakdown }) {
  const total = (['1', '2', '3', '4', '5'] as const).reduce((sum, k) => sum + (breakdown[k] ?? 0), 0)
  return (
    <ul className="breakdown" aria-label="Rating breakdown">
      {(['5', '4', '3', '2', '1'] as const).map((star) => {
        const count = breakdown[star] ?? 0
        const percent = total ? Math.round((count / total) * 100) : 0
        return (
          <li key={star} className="breakdown__row">
            <span className="breakdown__label">
              {star}
              <span aria-hidden="true">★</span>
              <span className="visually-hidden"> {star === '1' ? 'star' : 'stars'}:</span>
            </span>
            <span className="breakdown__bar" aria-hidden="true">
              <span className="breakdown__fill" style={{ width: `${percent}%` }} />
            </span>
            <span className="breakdown__count">
              {count}
              <span className="visually-hidden"> {count === 1 ? 'review' : 'reviews'}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
