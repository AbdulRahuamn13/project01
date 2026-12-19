import { useState } from 'react'
import { assetUrl } from '../api'
import { initials } from '../lib'

interface AvatarProps {
  name: string | null | undefined
  imageUrl: string | null | undefined
  size?: 'sm' | 'md' | 'lg'
}

/** Profile image, or the name's initials when there is none (or it fails to load). Decorative: the name is shown next to it. */
export function Avatar({ name, imageUrl, size = 'md' }: AvatarProps) {
  const [failed, setFailed] = useState(false)
  const src = assetUrl(imageUrl)
  return (
    <span className={`avatar avatar--${size}`} aria-hidden="true">
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : initials(name)}
    </span>
  )
}
