// Stand-ins for the Leaflet maps (jsdom can't render them). Use with:
//   vi.mock('../components/map', () => import('../test/mapMock'))
import type { ProviderSummary } from '../api'
import type { LatLng } from '../lib'

export function ResultsMap({ providers }: { providers: ProviderSummary[]; me?: LatLng | null }) {
  return (
    <div data-testid="results-map">
      {providers.map((p) => (
        <span key={p.id} data-testid={p.location.approximate ? 'map-circle' : 'map-pin'}>
          {p.name}
        </span>
      ))}
    </div>
  )
}

export function ProviderLocationMap({ location }: { location: { approximate: boolean } }) {
  return <div data-testid="provider-map">{location.approximate ? 'approximate area' : 'exact pin'}</div>
}

export function PinPicker({ value, onChange }: { value: LatLng | null; onChange: (p: LatLng) => void; approximate?: boolean }) {
  return (
    <div data-testid="pin-picker">
      <button type="button" onClick={() => onChange({ lat: 9.2, lng: 76.6 })}>
        Tap map (test)
      </button>
      {value && <span>pin {value.lat},{value.lng}</span>}
    </div>
  )
}
