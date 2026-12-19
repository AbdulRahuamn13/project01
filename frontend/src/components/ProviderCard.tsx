import { Link } from 'react-router-dom'
import type { ProviderSummary } from '../api'
import { formatDistance } from '../lib'
import { Avatar } from './Avatar'
import { TypeTag, VerifiedBadge } from './Badges'
import { StarRating } from './StarRating'

export function ProviderCard({ provider }: { provider: ProviderSummary }) {
  const approx = provider.location?.approximate
  return (
    <li className="card provider-card">
      <div className="provider-card__top">
        <Avatar name={provider.name} imageUrl={provider.profileImageUrl} />
        <div className="provider-card__title">
          <Link to={`/providers/${provider.id}`} className="provider-card__link">
            <span className="provider-card__name">{provider.name}</span>
          </Link>
          <span className="provider-card__badges">
            {provider.type && <TypeTag type={provider.type} />}
            {provider.isVerified && <VerifiedBadge />}
          </span>
        </div>
      </div>
      <span className="provider-card__meta">
        <span className="chip">{provider.categoryName}</span>
        <span className="provider-card__area">
          <span aria-hidden="true">📍 </span>
          {provider.area}
        </span>
        {provider.distanceKm !== null && provider.distanceKm !== undefined && (
          <span className="provider-card__distance">
            {approx ? 'about ' : ''}
            {formatDistance(provider.distanceKm)} away
          </span>
        )}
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
