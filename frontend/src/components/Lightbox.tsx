import { useEffect, useRef, useState } from 'react'
import { assetUrl } from '../api'

export interface LightboxImage {
  url: string
  caption?: string | null
}

interface LightboxProps {
  images: LightboxImage[]
  index: number
  onIndexChange: (index: number) => void
  onClose: () => void
  label?: string
}

/** Full-screen image viewer: Escape closes, arrow keys move. */
export function Lightbox({ images, index, onIndexChange, onClose, label = 'Photo viewer' }: LightboxProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const image = images[index]
  const many = images.length > 1

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    return () => previous?.focus?.()
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
      if (many && e.key === 'ArrowRight') onIndexChange((index + 1) % images.length)
      if (many && e.key === 'ArrowLeft') onIndexChange((index - 1 + images.length) % images.length)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [index, images.length, many, onClose, onIndexChange])

  if (!image) return null

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
      <div className="lightbox__inner" onClick={(e) => e.stopPropagation()}>
        <button ref={closeRef} type="button" className="lightbox__close btn btn--small" onClick={onClose}>
          Close
        </button>
        <img src={assetUrl(image.url)} alt={image.caption || `Photo ${index + 1} of ${images.length}`} />
        <p className="lightbox__caption">
          {image.caption && <span>{image.caption} · </span>}
          {index + 1} / {images.length}
        </p>
        {many && (
          <div className="lightbox__nav">
            <button
              type="button"
              className="btn btn--small btn--ghost"
              onClick={() => onIndexChange((index - 1 + images.length) % images.length)}
            >
              ← Previous
            </button>
            <button type="button" className="btn btn--small btn--ghost" onClick={() => onIndexChange((index + 1) % images.length)}>
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** A row of thumbnails that open in the lightbox. */
export function ImageStrip({ images, label, size = 'md' }: { images: LightboxImage[]; label: string; size?: 'sm' | 'md' }) {
  const [open, setOpen] = useState<number | null>(null)
  if (images.length === 0) return null
  return (
    <>
      <ul className={`thumbs thumbs--${size}`} aria-label={label}>
        {images.map((img, i) => (
          <li key={`${img.url}-${i}`}>
            <button type="button" className="thumb" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${images.length}${img.caption ? `: ${img.caption}` : ''}`}>
              <img src={assetUrl(img.url)} alt="" loading="lazy" />
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <Lightbox images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} label={label} />}
    </>
  )
}
