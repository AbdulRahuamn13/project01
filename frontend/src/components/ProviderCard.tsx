import { Link } from 'react-router-dom'
import type { ProviderSummary } from '../api'
import { StarRating } from './StarRating'

export function ProviderCard({ provider }: { provider: ProviderSummary }) {
  return (
    <li className="card provider-card">
      <Link to={`/providers/${provider.id}`} className="provider-card__link">
        <span className="provider-card__name">{provider.name}</span>
      </Link>
      <span className="provider-card__meta">
        <span className="chip">{provider.categoryName}</span>
        <span className="provider-card__area">
          <span aria-hidden="true">📍 </span>
          {provider.area}
        </span>
      </span>
      <StarRating value={provider.averageRating} count={provider.reviewCount} />
      <span className="provider-card__phone">
        <span aria-hidden="true">📞 </span>
        <span className="visually-hidden">Phone: </span>
        {provider.maskedPhone}
      </span>
    </li>
  )
}
