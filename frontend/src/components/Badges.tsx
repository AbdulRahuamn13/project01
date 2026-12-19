import { TYPE_LABELS, type ProviderType } from '../api'

export function VerifiedBadge() {
  return (
    <span className="badge badge--verified" title="Checked by the Local Providers team">
      <span aria-hidden="true">✔ </span>Verified
    </span>
  )
}

export function TypeTag({ type }: { type: ProviderType }) {
  return (
    <span className={`badge badge--${type}`}>
      <span aria-hidden="true">{type === 'shop' ? '🏪 ' : '🛠️ '}</span>
      {TYPE_LABELS[type]}
    </span>
  )
}
