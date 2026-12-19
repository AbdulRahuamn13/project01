import { useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, errorMessage, KIND_LABELS, KIND_ORDER, type AdminProviderInput, type Category } from '../api'
import {
  ADDRESS_MAX,
  DESCRIPTION_MAX,
  toProviderInput,
  validateProviderValues,
  type FieldErrors,
  type ProviderFormValues,
} from './providerFormValues'
import { ImagePicker } from './ImagePicker'
import { LocationField } from './LocationField'

interface ProviderFormProps {
  categories: Category[]
  initial: ProviderFormValues
  submitLabel: string
  /** Throw an ApiError to show its field errors. */
  onSubmit: (input: AdminProviderInput) => Promise<void>
  admin?: boolean
  idPrefix?: string
  footer?: ReactNode
}

/** Full listing form: merchant panel "Edit profile" and admin "Add provider". */
export function ProviderForm({ categories, initial, submitLabel, onSubmit, admin = false, idPrefix = 'pf', footer }: ProviderFormProps) {
  const [values, setValues] = useState<ProviderFormValues>(initial)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [uploading, setUploading] = useState(false)

  function set<K extends keyof ProviderFormValues>(key: K, value: ProviderFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }))
    setSaved(false)
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const found = validateProviderValues(values, admin)
    setErrors(found)
    setFormError(null)
    setSaved(false)
    if (Object.keys(found).length) {
      setFormError('Please fix the highlighted fields.')
      return
    }
    setSubmitting(true)
    try {
      await onSubmit(toProviderInput(values))
      setSaved(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && Object.keys(err.fieldErrors).length) {
        const fields = err.fieldErrors as FieldErrors
        if (fields.lat || fields.lng) fields.location = fields.lat || fields.lng
        setErrors(fields)
        setFormError('Please fix the highlighted fields.')
      } else if (err instanceof ApiError && err.status === 409) {
        setFormError(errorMessage(err, 'That phone number already owns a listing.'))
      } else {
        setFormError(errorMessage(err, 'Could not save the listing.'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const f = (key: string) => `${idPrefix}-${key}`
  const err = (key: keyof FieldErrors) =>
    errors[key] ? (
      <span id={f(`err-${key}`)} className="field-error">
        {errors[key]}
      </span>
    ) : null
  const aria = (key: keyof FieldErrors, hint?: string) => ({
    'aria-invalid': Boolean(errors[key]),
    'aria-describedby': [hint, errors[key] ? f(`err-${key}`) : ''].filter(Boolean).join(' ') || undefined,
  })

  return (
    <form onSubmit={submit} noValidate className="provider-form">
      <div className="field">
        <label htmlFor={f('name')}>Business or your name</label>
        <input id={f('name')} type="text" maxLength={100} value={values.name} onChange={(e) => set('name', e.target.value)} {...aria('name')} />
        {err('name')}
      </div>

      <div className="field">
        <label htmlFor={f('category')}>Category</label>
        <select id={f('category')} value={values.categoryId} onChange={(e) => set('categoryId', e.target.value)} {...aria('categoryId')}>
          <option value="">Choose a category</option>
          {KIND_ORDER.map((kind) => {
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
        {err('categoryId')}
      </div>

      <fieldset className="field" aria-describedby={errors.type ? f('err-type') : undefined}>
        <legend>Shop or skill?</legend>
        <div className="choice-grid choice-grid--two">
          <label className={`choice${values.type === 'shop' ? ' is-selected' : ''}`}>
            <input type="radio" name={f('type')} value="shop" checked={values.type === 'shop'} onChange={() => set('type', 'shop')} />
            <span>
              <strong>Shop</strong>
              <span className="hint">Exact pin and address are shown.</span>
            </span>
          </label>
          <label className={`choice${values.type === 'skill' ? ' is-selected' : ''}`}>
            <input type="radio" name={f('type')} value="skill" checked={values.type === 'skill'} onChange={() => set('type', 'skill')} />
            <span>
              <strong>Skill</strong>
              <span className="hint">Only an approximate area is shown.</span>
            </span>
          </label>
        </div>
        {err('type')}
      </fieldset>

      <div className="field">
        <label htmlFor={f('phone')}>Phone number customers can call</label>
        <input id={f('phone')} type="tel" inputMode="tel" autoComplete="tel" value={values.phone} onChange={(e) => set('phone', e.target.value)} {...aria('phone', f('hint-phone'))} />
        <span id={f('hint-phone')} className="hint">
          Shown masked to everyone; the full number only to signed-in users.
        </span>
        {err('phone')}
      </div>

      <div className="field">
        <label htmlFor={f('area')}>Area / locality</label>
        <input id={f('area')} type="text" maxLength={100} placeholder="e.g. Nooranad" value={values.area} onChange={(e) => set('area', e.target.value)} {...aria('area')} />
        {err('area')}
      </div>

      {values.type === 'shop' && (
        <div className="field">
          <label htmlFor={f('address')}>Shop address (optional)</label>
          <input id={f('address')} type="text" maxLength={ADDRESS_MAX} autoComplete="street-address" value={values.address} onChange={(e) => set('address', e.target.value)} {...aria('address')} />
          {err('address')}
        </div>
      )}

      <div className="field">
        <label htmlFor={f('description')}>Description (optional)</label>
        <textarea
          id={f('description')}
          rows={5}
          maxLength={DESCRIPTION_MAX}
          placeholder="What you offer, timings, languages spoken…"
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
          {...aria('description', f('hint-description'))}
        />
        <span id={f('hint-description')} className="hint">
          {values.description.length}/{DESCRIPTION_MAX}
        </span>
        {err('description')}
      </div>

      <ImagePicker
        label="Profile photo or logo (optional)"
        value={values.profileImageUrl ? [values.profileImageUrl] : []}
        onChange={(urls) => set('profileImageUrl', urls[0] ?? null)}
        max={1}
        onBusyChange={setUploading}
        error={errors.profileImageUrl}
      />

      <LocationField
        value={values.location}
        onChange={(p) => set('location', p)}
        approximate={values.type === 'skill'}
        error={errors.location}
        legend="Location"
      />

      {admin && (
        <>
          <div className="field">
            <label htmlFor={f('owner')}>Owner's phone (optional)</label>
            <input id={f('owner')} type="tel" inputMode="tel" value={values.ownerPhone} onChange={(e) => set('ownerPhone', e.target.value)} {...aria('ownerPhone', f('hint-owner'))} />
            <span id={f('hint-owner')} className="hint">
              Links the listing to this person's account (created if needed), so they can manage it.
            </span>
            {err('ownerPhone')}
          </div>
          <label className="check">
            <input type="checkbox" checked={values.isVerified} onChange={(e) => set('isVerified', e.target.checked)} />
            Mark as verified
          </label>
        </>
      )}

      {formError && (
        <p className="field-error" role="alert">
          {formError}
        </p>
      )}
      {saved && !formError && (
        <p className="alert alert--success" role="status">
          Saved.
        </p>
      )}
      <button type="submit" className="btn btn--block" disabled={submitting || uploading}>
        {submitting ? 'Saving…' : submitLabel}
      </button>
      {footer}
    </form>
  )
}
