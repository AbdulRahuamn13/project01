import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError, errorMessage, KIND_LABELS, KIND_ORDER, type Category } from '../api'
import { useAuth } from '../auth/context'
import { ErrorMessage, Loading } from '../components/Status'
import { looksLikePhone, normalizePhoneInput } from '../lib'

interface FormState {
  name: string
  categoryId: string
  phone: string
  area: string
  description: string
}

type FieldErrors = Partial<Record<keyof FormState, string>>

const DESCRIPTION_MAX = 1000

function validate(form: FormState): FieldErrors {
  const errors: FieldErrors = {}
  const name = form.name.trim()
  const area = form.area.trim()
  if (name.length < 2 || name.length > 100) errors.name = 'Name must be 2 to 100 characters.'
  if (!form.categoryId) errors.categoryId = 'Choose a category.'
  if (!looksLikePhone(normalizePhoneInput(form.phone))) errors.phone = 'Enter a valid phone number.'
  if (area.length < 2 || area.length > 100) errors.area = 'Area must be 2 to 100 characters.'
  if (form.description.length > DESCRIPTION_MAX) errors.description = `Keep the description under ${DESCRIPTION_MAX} characters.`
  return errors
}

export function BecomeProviderPage() {
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [catError, setCatError] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>({
    name: '',
    categoryId: '',
    phone: user?.phone ?? '',
    area: '',
    description: '',
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api
      .getCategories(controller.signal)
      .then(setCategories)
      .catch((e) => {
        if (!controller.signal.aborted) setCatError(errorMessage(e, 'Could not load categories.'))
      })
    return () => controller.abort()
  }, [])

  // Fill the phone once the user is known (e.g. after the session check).
  useEffect(() => {
    if (user?.phone) setForm((f) => (f.phone ? f : { ...f, phone: user.phone }))
  }, [user?.phone])

  if (user?.providerId) {
    return (
      <div className="page page--narrow">
        <div className="card">
          <h1>You already have a listing</h1>
          <p>Each account can have one listing.</p>
          <Link to={`/providers/${user.providerId}`} className="btn btn--block">
            View your listing
          </Link>
        </div>
      </div>
    )
  }

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validate(form)
    setErrors(found)
    setFormError(null)
    if (Object.keys(found).length > 0) return

    setSubmitting(true)
    try {
      const created = await api.createProvider({
        name: form.name.trim(),
        categoryId: Number(form.categoryId),
        phone: normalizePhoneInput(form.phone),
        area: form.area.trim(),
        description: form.description.trim(),
      })
      navigate(`/providers/${created.id}`, { replace: true })
      // Pick up user.providerId for the header and future visits.
      void refresh().catch(() => null)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setFormError('You already have a listing.')
        await refresh().catch(() => null)
      } else if (err instanceof ApiError && err.status === 400) {
        const fields = err.fieldErrors as FieldErrors
        setErrors(fields)
        setFormError(Object.keys(fields).length ? 'Please fix the highlighted fields.' : errorMessage(err))
      } else {
        setFormError(errorMessage(err, 'Could not create your listing.'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const describedBy = (key: keyof FormState, hint?: string) =>
    [hint, errors[key] ? `err-${key}` : undefined].filter(Boolean).join(' ') || undefined

  return (
    <div className="page page--narrow become-provider">
      <h1>List your service</h1>
      <p className="muted">Shops, service workers and craftspeople can list for free. People nearby can then find and call you.</p>

      {catError && <ErrorMessage message={catError} />}
      {!categories && !catError && <Loading label="Loading categories…" />}

      <form className="card" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="bp-name">Business or your name</label>
          <input
            id="bp-name"
            type="text"
            maxLength={100}
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy('name')}
            required
          />
          {errors.name && (
            <span id="err-name" className="field-error">
              {errors.name}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="bp-category">Category</label>
          <select
            id="bp-category"
            value={form.categoryId}
            onChange={(e) => set('categoryId', e.target.value)}
            aria-invalid={Boolean(errors.categoryId)}
            aria-describedby={describedBy('categoryId')}
            required
          >
            <option value="">Choose a category</option>
            {categories &&
              KIND_ORDER.map((kind) => {
                const group = categories.filter((c) => c.kind === kind)
                if (!group.length) return null
                return (
                  <optgroup key={kind} label={KIND_LABELS[kind]}>
                    {group.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                )
              })}
          </select>
          {errors.categoryId && (
            <span id="err-categoryId" className="field-error">
              {errors.categoryId}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="bp-phone">Phone number customers can call</label>
          <input
            id="bp-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={describedBy('phone', 'hint-phone')}
            required
          />
          <span id="hint-phone" className="hint">
            Shown masked to everyone; the full number only to signed-in users.
          </span>
          {errors.phone && (
            <span id="err-phone" className="field-error">
              {errors.phone}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="bp-area">Area / locality</label>
          <input
            id="bp-area"
            type="text"
            maxLength={100}
            placeholder="e.g. Nooranad"
            value={form.area}
            onChange={(e) => set('area', e.target.value)}
            aria-invalid={Boolean(errors.area)}
            aria-describedby={describedBy('area')}
            required
          />
          {errors.area && (
            <span id="err-area" className="field-error">
              {errors.area}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="bp-description">Description (optional)</label>
          <textarea
            id="bp-description"
            rows={5}
            maxLength={DESCRIPTION_MAX}
            placeholder="What you offer, timings, languages spoken…"
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={describedBy('description', 'hint-description')}
          />
          <span id="hint-description" className="hint">
            {form.description.length}/{DESCRIPTION_MAX}
          </span>
          {errors.description && (
            <span id="err-description" className="field-error">
              {errors.description}
            </span>
          )}
        </div>

        {formError && (
          <p className="field-error" role="alert">
            {formError}
          </p>
        )}

        <button type="submit" className="btn btn--block" disabled={submitting}>
          {submitting ? 'Creating listing…' : 'Create listing'}
        </button>
      </form>
    </div>
  )
}
