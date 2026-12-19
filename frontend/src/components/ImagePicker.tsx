import { useId, useRef, useState } from 'react'
import { api, assetUrl, checkImageFile, errorMessage, UPLOAD_ACCEPT } from '../api'

interface ImagePickerProps {
  label: string
  /** Uploaded URLs (relative, as returned by POST /api/uploads). */
  value: string[]
  onChange: (urls: string[]) => void
  max: number
  hint?: string
  /** Lets a parent disable its submit button while photos upload. */
  onBusyChange?: (busy: boolean) => void
  error?: string | null
}

/** Pick photos, check them (JPEG/PNG/WebP, ≤ 5 MB), upload them and show thumbnails with Remove buttons. */
export function ImagePicker({ label, value, onChange, max, hint, onBusyChange, error }: ImagePickerProps) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const left = max - value.length

  function setBusyBoth(b: boolean) {
    setBusy(b)
    onBusyChange?.(b)
  }

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    const picked = Array.from(files)
    if (inputRef.current) inputRef.current.value = ''
    setProblem(null)

    const messages: string[] = []
    if (picked.length > left) {
      messages.push(left === 0 ? `You can add up to ${max} ${max === 1 ? 'photo' : 'photos'}.` : `Only ${left} more ${left === 1 ? 'photo fits' : 'photos fit'}.`)
    }
    const valid: File[] = []
    for (const file of picked.slice(0, Math.max(0, left))) {
      const msg = checkImageFile(file)
      if (msg) messages.push(msg)
      else valid.push(file)
    }

    let urls = value
    if (valid.length) {
      setBusyBoth(true)
      try {
        for (const file of valid) {
          const url = await api.uploadImage(file)
          urls = [...urls, url]
          onChange(urls)
        }
      } catch (e) {
        messages.push(errorMessage(e, 'Could not upload the photo. Please try again.'))
      } finally {
        setBusyBoth(false)
      }
    }
    if (messages.length) setProblem(messages.join(' '))
  }

  const shownError = problem || error
  return (
    <div className="field image-picker">
      <label htmlFor={id}>{label}</label>
      {hint && (
        <span className="hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
      {value.length > 0 && (
        <ul className="thumbs thumbs--sm">
          {value.map((url, i) => (
            <li key={url} className="thumb thumb--removable">
              <img src={assetUrl(url)} alt={`Selected photo ${i + 1}`} />
              <button
                type="button"
                className="thumb__remove"
                aria-label={`Remove photo ${i + 1}`}
                onClick={() => onChange(value.filter((u) => u !== url))}
                disabled={busy}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={UPLOAD_ACCEPT}
        multiple={max > 1}
        disabled={busy || left <= 0}
        onChange={(e) => onFiles(e.target.files)}
        aria-describedby={[hint ? `${id}-hint` : '', shownError ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined}
        className="file-input"
      />
      {busy && (
        <span className="hint" role="status">
          Uploading…
        </span>
      )}
      {!busy && left <= 0 && max > 1 && <span className="hint">That's the maximum of {max} photos.</span>}
      {shownError && (
        <span id={`${id}-err`} className="field-error" role="alert">
          {shownError}
        </span>
      )}
    </div>
  )
}
