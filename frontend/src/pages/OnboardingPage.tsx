import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError, errorMessage, KIND_LABELS, type Category, type ProviderType } from '../api'
import { useAuth } from '../auth/context'
import { CategoryPicker } from '../components/CategoryPicker'
import { ImagePicker } from '../components/ImagePicker'
import { LocationField } from '../components/LocationField'
import { ErrorMessage, Loading } from '../components/Status'
import { safeReturnTo, type LatLng } from '../lib'

type Step = 'choice' | 'name' | 'category' | 'type' | 'details'

interface Details {
  name: string
  area: string
  address: string
  profileImageUrl: string | null
  location: LatLng | null
}

type DetailErrors = Partial<Record<keyof Details, string>>

const PROVIDER_STEPS: Step[] = ['category', 'type', 'details']

/**
 * First-login question ("What brings you here?") and the short provider path:
 * category → shop or skill → name, area, (address), photo, location → listing created.
 */
export function OnboardingPage({ startAs }: { startAs?: 'provider' }) {
  const [params] = useSearchParams()
  const wantsProvider = startAs === 'provider' || params.get('as') === 'provider'
  const returnTo = safeReturnTo(params.get('returnTo'))
  const navigate = useNavigate()
  const { user, updateUser, refresh } = useAuth()

  const [step, setStep] = useState<Step>(wantsProvider ? 'category' : 'choice')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')

  const [categories, setCategories] = useState<Category[] | null>(null)
  const [catError, setCatError] = useState<string | null>(null)
  const [catReload, setCatReload] = useState(0)
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [type, setType] = useState<ProviderType | null>(null)
  const [details, setDetails] = useState<Details>({ name: '', area: '', address: '', profileImageUrl: null, location: null })
  const [errors, setErrors] = useState<DetailErrors>({})
  const [uploading, setUploading] = useState(false)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    headingRef.current?.focus()
  }, [step])

  useEffect(() => {
    if (!PROVIDER_STEPS.includes(step) || categories) return
    const controller = new AbortController()
    api
      .getCategories(controller.signal)
      .then((list) => {
        setCatError(null)
        setCategories(list)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setCatError(errorMessage(e, 'Could not load categories.'))
      })
    return () => controller.abort()
  }, [step, categories, catReload])

  // Already done? Don't ask again.
  if (user?.providerId && step !== 'name') return <Navigate to="/merchant" replace />
  if (user?.onboarded && !wantsProvider && step === 'choice') return <Navigate to={returnTo} replace />

  async function chooseUser() {
    setBusy(true)
    setError(null)
    try {
      const updated = await api.completeOnboardingAsUser()
      updateUser(updated)
      if (!updated.name) setStep('name')
      else navigate(returnTo, { replace: true })
    } catch (e) {
      setError(errorMessage(e, 'Could not save your answer.'))
    } finally {
      setBusy(false)
    }
  }

  async function saveName(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      navigate(returnTo, { replace: true })
      return
    }
    setBusy(true)
    setError(null)
    try {
      updateUser(await api.updateMe({ name: trimmed }))
      navigate(returnTo, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError && err.status === 400 ? (err.fieldErrors.name ?? 'Please check your name.') : errorMessage(err, 'Could not save your name.'))
    } finally {
      setBusy(false)
    }
  }

  function setDetail<K extends keyof Details>(key: K, value: Details[K]) {
    setDetails((d) => ({ ...d, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function createListing(e: FormEvent) {
    e.preventDefault()
    const found: DetailErrors = {}
    const n = details.name.trim()
    const a = details.area.trim()
    if (n.length < 2 || n.length > 100) found.name = 'Name must be 2 to 100 characters.'
    if (a.length < 2 || a.length > 100) found.area = 'Area must be 2 to 100 characters.'
    if (details.address.length > 200) found.address = 'Keep the address under 200 characters.'
    if (!details.location) found.location = 'Please set your location: tap “Use my current location” or the map.'
    setErrors(found)
    setError(null)
    if (Object.keys(found).length || !categoryId || !type || !details.location) return
    if (!user) {
      setError('Your session has ended. Please sign in again.')
      return
    }

    setBusy(true)
    try {
      const created = await api.createProvider({
        name: n,
        categoryId,
        type,
        phone: user.phone,
        area: a,
        address: type === 'shop' && details.address.trim() ? details.address.trim() : undefined,
        lat: details.location.lat,
        lng: details.location.lng,
        profileImageUrl: details.profileImageUrl ?? undefined,
      })
      updateUser({ ...user, onboarded: true, providerId: created.id })
      void refresh().catch(() => null)
      navigate('/merchant', { replace: true, state: { welcome: true } })
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError('You already have a listing. Opening your merchant panel…')
        await refresh().catch(() => null)
      } else if (err instanceof ApiError && err.status === 400 && Object.keys(err.fieldErrors).length) {
        const f = err.fieldErrors
        setErrors({ name: f.name, area: f.area, address: f.address, location: f.lat || f.lng, profileImageUrl: f.profileImageUrl })
        setError(f.categoryId || f.type || f.phone || 'Please fix the highlighted fields.')
      } else {
        setError(errorMessage(err, 'Could not create your listing.'))
      }
    } finally {
      setBusy(false)
    }
  }

  function back() {
    setError(null)
    const i = PROVIDER_STEPS.indexOf(step)
    if (i > 0) setStep(PROVIDER_STEPS[i - 1])
    else if (!user?.onboarded) setStep('choice')
    else navigate(-1)
  }

  const stepNo = PROVIDER_STEPS.indexOf(step) + 1
  const category = categories?.find((c) => c.id === categoryId)
  const errorBox = error && (
    <p className="field-error" role="alert">
      {error}
    </p>
  )

  return (
    <div className="page page--narrow onboarding">
      {stepNo > 0 && (
        <p className="step-indicator">
          Step {stepNo} of {PROVIDER_STEPS.length}
        </p>
      )}

      {step === 'choice' && (
        <div className="card">
          <h1 ref={headingRef} tabIndex={-1}>
            What brings you here?
          </h1>
          <p className="muted">Pick one. You can always list your own service later.</p>
          <div className="big-choices">
            <button type="button" className="big-choice" onClick={chooseUser} disabled={busy}>
              <span className="big-choice__icon" aria-hidden="true">
                🔍
              </span>
              <span>
                <strong>I'm looking for providers</strong>
                <span className="hint">Find shops, service workers and craftspeople nearby.</span>
              </span>
            </button>
            <button
              type="button"
              className="big-choice"
              onClick={() => {
                setError(null)
                setStep('category')
              }}
              disabled={busy}
            >
              <span className="big-choice__icon" aria-hidden="true">
                🧰
              </span>
              <span>
                <strong>I'm a provider</strong>
                <span className="hint">I have a shop, or I offer a service or craft.</span>
              </span>
            </button>
          </div>
          {busy && <Loading label="Saving…" />}
          {errorBox}
        </div>
      )}

      {step === 'name' && (
        <form className="card" onSubmit={saveName} noValidate>
          <h1 ref={headingRef} tabIndex={-1}>
            You're all set
          </h1>
          <p className="muted">Add your name so providers know who wrote a review. You can skip this.</p>
          <div className="field">
            <label htmlFor="ob-user-name">Your name (optional)</label>
            <input id="ob-user-name" type="text" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          {errorBox}
          <button type="submit" className="btn btn--block" disabled={busy}>
            {busy ? 'Saving…' : 'Save and continue'}
          </button>
          <button type="button" className="btn btn--ghost btn--block" onClick={() => navigate(returnTo, { replace: true })} disabled={busy}>
            Skip for now
          </button>
        </form>
      )}

      {step === 'category' && (
        <div className="card">
          <h1 ref={headingRef} tabIndex={-1}>
            What do you offer?
          </h1>
          <p className="muted">Choose the category that fits you best.</p>
          {catError && <ErrorMessage message={catError} onRetry={() => setCatReload((n) => n + 1)} />}
          {!categories && !catError && <Loading label="Loading categories…" />}
          {categories && <CategoryPicker categories={categories} value={categoryId} onChange={setCategoryId} />}
          <div className="button-row button-row--sticky">
            <button type="button" className="btn btn--ghost" onClick={back}>
              Back
            </button>
            <button type="button" className="btn" disabled={!categoryId} onClick={() => setStep('type')}>
              Next
            </button>
          </div>
        </div>
      )}

      {step === 'type' && (
        <div className="card">
          <h1 ref={headingRef} tabIndex={-1}>
            Do you have a shop, or do you share a skill?
          </h1>
          {category && (
            <p className="muted">
              {category.name} · {KIND_LABELS[category.kind]}
            </p>
          )}
          <fieldset className="choice-group">
            <legend className="visually-hidden">Shop or skill</legend>
            <div className="big-choices">
              <label className={`big-choice${type === 'shop' ? ' is-selected' : ''}`}>
                <input type="radio" name="ob-type" value="shop" checked={type === 'shop'} onChange={() => setType('shop')} />
                <span className="big-choice__icon" aria-hidden="true">
                  🏪
                </span>
                <span>
                  <strong>I have a shop</strong>
                  <span className="hint">A place customers can visit. Your exact pin and address are shown.</span>
                </span>
              </label>
              <label className={`big-choice${type === 'skill' ? ' is-selected' : ''}`}>
                <input type="radio" name="ob-type" value="skill" checked={type === 'skill'} onChange={() => setType('skill')} />
                <span className="big-choice__icon" aria-hidden="true">
                  🛠️
                </span>
                <span>
                  <strong>I share a skill</strong>
                  <span className="hint">No shop, e.g. you visit homes or work from home. Only an approximate area (about 1 km) is shown, never your exact location.</span>
                </span>
              </label>
            </div>
          </fieldset>
          <div className="button-row button-row--sticky">
            <button type="button" className="btn btn--ghost" onClick={back}>
              Back
            </button>
            <button type="button" className="btn" disabled={!type} onClick={() => setStep('details')}>
              Next
            </button>
          </div>
        </div>
      )}

      {step === 'details' && (
        <form className="card" onSubmit={createListing} noValidate>
          <h1 ref={headingRef} tabIndex={-1}>
            Almost done
          </h1>
          <p className="muted">
            Customers will call you on <strong>{user?.phone}</strong>. You can change this and add more later in your merchant panel.
          </p>
          <div className="field">
            <label htmlFor="ob-name">{type === 'shop' ? 'Shop name' : 'Your name or business name'}</label>
            <input
              id="ob-name"
              type="text"
              maxLength={100}
              value={details.name}
              onChange={(e) => setDetail('name', e.target.value)}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'ob-err-name' : undefined}
            />
            {errors.name && (
              <span id="ob-err-name" className="field-error">
                {errors.name}
              </span>
            )}
          </div>
          <div className="field">
            <label htmlFor="ob-area">Area / locality</label>
            <input
              id="ob-area"
              type="text"
              maxLength={100}
              placeholder="e.g. Nooranad"
              value={details.area}
              onChange={(e) => setDetail('area', e.target.value)}
              aria-invalid={Boolean(errors.area)}
              aria-describedby={errors.area ? 'ob-err-area' : undefined}
            />
            {errors.area && (
              <span id="ob-err-area" className="field-error">
                {errors.area}
              </span>
            )}
          </div>
          {type === 'shop' && (
            <div className="field">
              <label htmlFor="ob-address">Shop address (optional)</label>
              <input
                id="ob-address"
                type="text"
                maxLength={200}
                autoComplete="street-address"
                value={details.address}
                onChange={(e) => setDetail('address', e.target.value)}
                aria-invalid={Boolean(errors.address)}
                aria-describedby={errors.address ? 'ob-err-address' : undefined}
              />
              {errors.address && (
                <span id="ob-err-address" className="field-error">
                  {errors.address}
                </span>
              )}
            </div>
          )}
          <ImagePicker
            label="Profile photo or logo (optional)"
            value={details.profileImageUrl ? [details.profileImageUrl] : []}
            onChange={(urls) => setDetail('profileImageUrl', urls[0] ?? null)}
            max={1}
            onBusyChange={setUploading}
            error={errors.profileImageUrl}
          />
          <LocationField
            value={details.location}
            onChange={(p) => setDetail('location', p)}
            approximate={type === 'skill'}
            error={errors.location}
            legend={type === 'shop' ? 'Where is your shop?' : 'Where do you work?'}
          />
          {errorBox}
          {error?.startsWith('You already have a listing') && (
            <Link to="/merchant" className="btn btn--ghost btn--block">
              Open merchant panel
            </Link>
          )}
          <div className="button-row">
            <button type="button" className="btn btn--ghost" onClick={back} disabled={busy}>
              Back
            </button>
            <button type="submit" className="btn" disabled={busy || uploading}>
              {busy ? 'Creating…' : 'Create my listing'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
