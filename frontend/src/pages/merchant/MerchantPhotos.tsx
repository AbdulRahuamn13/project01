import { useState, type FormEvent } from 'react'
import { api, assetUrl, errorMessage, type ProviderDetail, type ProviderImage } from '../../api'
import { ImagePicker } from '../../components/ImagePicker'

export const MAX_IMAGES = 12

export function MerchantPhotos({ provider, onChange }: { provider: ProviderDetail; onChange: (images: ProviderImage[]) => void }) {
  const images = provider.images ?? []
  const [url, setUrl] = useState<string[]>([])
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const isCraft = provider.categoryKind === 'craft'
  const noun = isCraft ? 'works' : 'photos'

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!url[0]) {
      setError('Choose a photo first.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const created = await api.addProviderImage(provider.id, url[0], caption.trim() || undefined)
      onChange([...images, created])
      setUrl([])
      setCaption('')
      setNotice('Photo added.')
    } catch (err) {
      setError(errorMessage(err, 'Could not add the photo.'))
    } finally {
      setBusy(false)
    }
  }

  async function remove(image: ProviderImage) {
    if (!window.confirm('Delete this photo?')) return
    setError(null)
    setNotice(null)
    try {
      await api.deleteProviderImage(provider.id, image.id)
      onChange(images.filter((i) => i.id !== image.id))
      setNotice('Photo deleted.')
    } catch (err) {
      setError(errorMessage(err, 'Could not delete the photo.'))
    }
  }

  return (
    <section aria-labelledby="photos-heading">
      <h2 id="photos-heading">{isCraft ? 'Your works' : provider.type === 'shop' ? 'Shop photos' : 'Photos'}</h2>
      <p className="muted">
        {isCraft ? 'Show your best pieces. ' : 'Good photos help people trust you. '}
        {images.length} of {MAX_IMAGES} {noun} used.
      </p>
      {images.length > 0 && (
        <ul className="photo-grid">
          {images.map((img, i) => (
            <li key={img.id} className="photo-grid__item">
              <img src={assetUrl(img.url)} alt={img.caption || `Photo ${i + 1}`} loading="lazy" />
              {img.caption && <p className="small">{img.caption}</p>}
              <button type="button" className="btn btn--small btn--danger" onClick={() => remove(img)} aria-label={`Delete photo ${i + 1}${img.caption ? `: ${img.caption}` : ''}`}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      {notice && (
        <p className="alert alert--success" role="status">
          {notice}
        </p>
      )}
      {images.length < MAX_IMAGES ? (
        <form className="card card--inset" onSubmit={add} noValidate>
          <h3>Add a photo</h3>
          <ImagePicker label="Photo" hint="JPEG, PNG or WebP, up to 5 MB" value={url} onChange={setUrl} max={1} onBusyChange={setUploading} />
          <div className="field">
            <label htmlFor="photo-caption">Caption (optional)</label>
            <input id="photo-caption" type="text" maxLength={200} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn" disabled={busy || uploading || !url[0]}>
            {busy ? 'Adding…' : 'Add photo'}
          </button>
        </form>
      ) : (
        <p className="muted">You've reached the maximum of {MAX_IMAGES}. Delete one to add another.</p>
      )}
    </section>
  )
}
