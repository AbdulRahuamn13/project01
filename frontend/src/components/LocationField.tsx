import { useState } from 'react'
import { getCurrentPosition, type LatLng } from '../lib'
import { PinPicker } from './map'

interface LocationFieldProps {
  value: LatLng | null
  onChange: (value: LatLng) => void
  /** Skill providers: only an approximate area (about 1 km) is shown publicly. */
  approximate?: boolean
  error?: string | null
  legend?: string
}

/** "Use my current location" + a map where the pin can be tapped or dragged. */
export function LocationField({ value, onChange, approximate = false, error, legend = 'Your location' }: LocationFieldProps) {
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)

  async function useMyLocation() {
    setLocating(true)
    setGeoError(null)
    const result = await getCurrentPosition()
    setLocating(false)
    if (result.ok) onChange(result.position)
    else setGeoError(result.message)
  }

  return (
    <fieldset className="field location-field" aria-describedby={error ? 'location-error' : undefined}>
      <legend>{legend}</legend>
      <p className="hint">
        {approximate
          ? 'Customers will only see an approximate area (about 1 km around this point), never the exact spot.'
          : 'Customers will see this exact spot on the map, so they can find your shop.'}
      </p>
      <button type="button" className="btn btn--ghost btn--block" onClick={useMyLocation} disabled={locating}>
        <span aria-hidden="true">📍 </span>
        {locating ? 'Finding your location…' : 'Use my current location'}
      </button>
      {geoError && (
        <p className="field-error" role="alert">
          {geoError}
        </p>
      )}
      <p className="hint">Or tap the map to place the pin, then drag it to the right spot.</p>
      <PinPicker value={value} onChange={onChange} approximate={approximate} />
      <p className="hint" aria-live="polite">
        {value ? `Pin set at ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}.` : 'No location set yet.'}
      </p>
      {error && (
        <p id="location-error" className="field-error">
          {error}
        </p>
      )}
    </fieldset>
  )
}
