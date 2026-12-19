import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  api,
  ApiError,
  errorMessage,
  isAbortError,
  type AdminProviderInput,
  type Category,
  type MerchantStats,
  type ProviderDetail,
} from '../api'
import { useAuth } from '../auth/context'
import { Avatar } from '../components/Avatar'
import { TypeTag, VerifiedBadge } from '../components/Badges'
import { ProviderForm } from '../components/ProviderForm'
import { valuesFromProvider } from '../components/providerFormValues'
import { RatingBreakdown } from '../components/RatingBreakdown'
import { ErrorMessage, Loading } from '../components/Status'
import { tabPanelProps } from '../components/tabPanel'
import { Tabs, type TabDef } from '../components/Tabs'
import { MerchantPhotos } from './merchant/MerchantPhotos'
import { MerchantReviews } from './merchant/MerchantReviews'
import { MerchantVerification } from './merchant/MerchantVerification'

type Tab = 'overview' | 'reviews' | 'photos' | 'profile' | 'verification'
const TAB_IDS: Tab[] = ['overview', 'reviews', 'photos', 'profile', 'verification']

function ProfileEditor({ provider, onSaved }: { provider: ProviderDetail; onSaved: (p: ProviderDetail) => void }) {
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [phone, setPhone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      api.getCategories(controller.signal),
      // ProviderDetail only has the masked number; the owner can read the full one.
      api.getProviderPhone(provider.id).then((r) => r.phone).catch(() => ''),
    ])
      .then(([cats, ph]) => {
        setCategories(cats)
        setPhone(ph)
      })
      .catch((e) => {
        if (!isAbortError(e)) setError(errorMessage(e, 'Could not load the form.'))
      })
    return () => controller.abort()
  }, [provider.id])

  if (error) return <ErrorMessage message={error} />
  if (!categories || phone === null) return <Loading label="Loading your details…" />

  async function save(input: AdminProviderInput) {
    // isVerified / ownerPhone are admin-only fields.
    const { isVerified: _v, ownerPhone: _o, ...body } = input
    void _v
    void _o
    onSaved(await api.updateProvider(provider.id, body))
  }

  return (
    <section aria-labelledby="profile-heading">
      <h2 id="profile-heading">Edit your listing</h2>
      <ProviderForm categories={categories} initial={valuesFromProvider(provider, phone)} submitLabel="Save changes" onSubmit={save} idPrefix="mp" />
    </section>
  )
}

export function MerchantPage() {
  const { user, refresh } = useAuth()
  const location = useLocation()
  const welcome = Boolean((location.state as { welcome?: boolean } | null)?.welcome)
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab') as Tab | null
  const tab: Tab = tabParam && TAB_IDS.includes(tabParam) ? tabParam : 'overview'

  const [provider, setProvider] = useState<ProviderDetail | null>(null)
  const [noListing, setNoListing] = useState(false)
  const [stats, setStats] = useState<MerchantStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const staleProviderId = useRef(user?.providerId)

  const loadStats = useCallback(() => {
    api
      .getMyStats()
      .then(setStats)
      .catch(() => {
        /* Stats are a nice-to-have; the rest of the panel still works. */
      })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    api
      .getMyProvider(controller.signal)
      .then((p) => {
        setProvider(p)
        setNoListing(false)
        loadStats()
      })
      .catch((e) => {
        if (isAbortError(e)) return
        if (e instanceof ApiError && e.status === 404) {
          setNoListing(true)
          // The stored user still thinks there's a listing: refresh it so the header updates.
          if (staleProviderId.current) void refresh().catch(() => null)
        } else {
          setError(errorMessage(e, 'Could not load your listing.'))
        }
      })
    return () => controller.abort()
  }, [reload, loadStats, refresh])

  if (error) {
    return (
      <div className="page">
        <h1>Merchant panel</h1>
        <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />
      </div>
    )
  }

  if (noListing) {
    return (
      <div className="page page--narrow">
        <div className="card cta">
          <h1>Become a provider</h1>
          <p>Have a shop, or offer a service or craft? List yourself for free and get found by people nearby. It takes about a minute.</p>
          <Link to="/become-provider" className="btn btn--block">
            Become a provider
          </Link>
          <Link to="/providers" className="btn btn--ghost btn--block">
            Keep browsing
          </Link>
        </div>
      </div>
    )
  }

  if (!provider) {
    return (
      <div className="page">
        <Loading label="Loading your merchant panel…" />
      </div>
    )
  }

  const tabs: TabDef<Tab>[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'reviews', label: 'Reviews', badge: stats?.unrepliedReviews },
    { id: 'photos', label: provider.categoryKind === 'craft' ? 'Works' : 'Photos' },
    { id: 'profile', label: 'Edit profile' },
    { id: 'verification', label: 'Verification' },
  ]

  function selectTab(next: Tab) {
    const p = new URLSearchParams(params)
    if (next === 'overview') p.delete('tab')
    else p.set('tab', next)
    setParams(p, { replace: true })
  }

  const s = stats
  return (
    <div className="page merchant">
      <div className="panel-head">
        <Avatar name={provider.name} imageUrl={provider.profileImageUrl} size="lg" />
        <div>
          <p className="eyebrow">Merchant panel</p>
          <h1>{provider.name}</h1>
          <p className="provider-card__badges">
            <TypeTag type={provider.type} />
            {provider.isVerified && <VerifiedBadge />}
            <Link to={`/providers/${provider.id}`} className="btn btn--link btn--small">
              View public page
            </Link>
          </p>
        </div>
      </div>

      {welcome && (
        <p className="alert alert--success" role="status">
          🎉 Your listing is live! Add photos and a description so customers can get to know you.
        </p>
      )}

      <Tabs tabs={tabs} active={tab} onChange={selectTab} label="Merchant panel sections" idPrefix="merchant" />

      <div {...tabPanelProps('merchant', tab)}>
        {tab === 'overview' && (
          <section aria-labelledby="stats-heading">
            <h2 id="stats-heading" className="visually-hidden">
              Your numbers
            </h2>
            {!s ? (
              <Loading label="Loading your numbers…" />
            ) : (
              <>
                <ul className="stat-grid">
                  <li className="stat">
                    <span className="stat__value">{s.reviewCount ? s.averageRating.toFixed(1) : '–'}</span>
                    <span className="stat__label">Average rating</span>
                  </li>
                  <li className="stat">
                    <span className="stat__value">{s.reviewCount}</span>
                    <span className="stat__label">Reviews</span>
                  </li>
                  <li className="stat">
                    <span className="stat__value">{s.reviewsLast30Days}</span>
                    <span className="stat__label">Last 30 days</span>
                  </li>
                  <li className={`stat${s.unrepliedReviews ? ' stat--attention' : ''}`}>
                    <span className="stat__value">{s.unrepliedReviews}</span>
                    <span className="stat__label">Waiting for your reply</span>
                  </li>
                </ul>
                <div className="card">
                  <h3>Rating breakdown</h3>
                  <RatingBreakdown breakdown={s.ratingBreakdown} />
                </div>
                <div className="card">
                  <h3>Verification</h3>
                  <p>
                    {s.isVerified ? (
                      <VerifiedBadge />
                    ) : s.pendingVerification ? (
                      <span className="badge badge--pending">Pending review</span>
                    ) : (
                      <>
                        <span className="badge badge--muted">Not verified</span>{' '}
                        <button type="button" className="btn btn--link" onClick={() => selectTab('verification')}>
                          Request verification
                        </button>
                      </>
                    )}
                  </p>
                </div>
                {s.unrepliedReviews > 0 && (
                  <button type="button" className="btn btn--block" onClick={() => selectTab('reviews')}>
                    Reply to {s.unrepliedReviews} {s.unrepliedReviews === 1 ? 'review' : 'reviews'}
                  </button>
                )}
              </>
            )}
          </section>
        )}
        {tab === 'reviews' && <MerchantReviews providerId={provider.id} onReplyChange={loadStats} />}
        {tab === 'photos' && <MerchantPhotos provider={provider} onChange={(images) => setProvider({ ...provider, images })} />}
        {tab === 'profile' && <ProfileEditor provider={provider} onSaved={(p) => setProvider({ ...p, images: p.images ?? provider.images })} />}
        {tab === 'verification' && <MerchantVerification providerId={provider.id} isVerified={provider.isVerified} onChange={loadStats} />}
      </div>
    </div>
  )
}
