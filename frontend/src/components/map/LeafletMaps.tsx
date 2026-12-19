// All Leaflet code lives here so it can be lazy-loaded (and mocked in tests).
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png'
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import shadowUrl from 'leaflet/dist/images/marker-shadow.png'
import { useEffect, useMemo, useState } from 'react'
import { Circle, CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { Link } from 'react-router-dom'
import { TYPE_LABELS, type GeoLocation, type ProviderSummary } from '../../api'
import { formatDistance, type LatLng } from '../../lib'
import { APPROX_RADIUS_M, DEFAULT_CENTER, DEFAULT_ZOOM, TILE_ATTRIBUTION, TILE_URL } from './config'

// Bundlers rename Leaflet's marker images, so point the default icon at the imported URLs.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({ iconRetinaUrl, iconUrl, shadowUrl })

const APPROX_STYLE = { color: '#0f766e', weight: 1, fillColor: '#14b8a6', fillOpacity: 0.15 }
const ME_STYLE = { color: '#1d4ed8', weight: 2, fillColor: '#3b82f6', fillOpacity: 0.9 }

function Tiles() {
  return <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
}

const toTuple = (p: LatLng): [number, number] => [p.lat, p.lng]

// ---------- Results map ----------

function FitToResults({ points, me }: { points: LatLng[]; me?: LatLng | null }) {
  const map = useMap()
  useEffect(() => {
    const all = me ? [...points, me] : points
    if (all.length === 0) return
    if (all.length === 1) {
      map.setView(toTuple(all[0]), 14)
      return
    }
    map.fitBounds(L.latLngBounds(all.map(toTuple)), { padding: [32, 32], maxZoom: 15 })
  }, [map, points, me])
  return null
}

function ProviderPopup({ provider }: { provider: ProviderSummary }) {
  return (
    <Popup>
      <strong>
        <Link to={`/providers/${provider.id}`}>{provider.name}</Link>
      </strong>
      <br />
      {provider.categoryName} · {TYPE_LABELS[provider.type]}
      {provider.isVerified && ' · ✔ Verified'}
      {provider.distanceKm !== null && (
        <>
          <br />
          {provider.location.approximate ? 'About ' : ''}
          {formatDistance(provider.distanceKm)} away
        </>
      )}
      {provider.location.approximate && (
        <>
          <br />
          <em>Approximate area</em>
        </>
      )}
    </Popup>
  )
}

export function ResultsMap({ providers: all, me }: { providers: ProviderSummary[]; me?: LatLng | null }) {
  // Older (v1) responses have no location; just leave those off the map.
  const providers = useMemo(() => all.filter((p) => p.location), [all])
  const points = useMemo(() => providers.map((p) => ({ lat: p.location.lat, lng: p.location.lng })), [providers])
  return (
    <MapContainer center={toTuple(me ?? DEFAULT_CENTER)} zoom={DEFAULT_ZOOM} className="map map--results">
      <Tiles />
      <FitToResults points={points} me={me} />
      {me && (
        <CircleMarker center={toTuple(me)} radius={8} pathOptions={ME_STYLE}>
          <Popup>You are here</Popup>
        </CircleMarker>
      )}
      {providers.map((p) =>
        p.location.approximate ? (
          <Circle key={p.id} center={[p.location.lat, p.location.lng]} radius={APPROX_RADIUS_M} pathOptions={APPROX_STYLE}>
            <ProviderPopup provider={p} />
          </Circle>
        ) : (
          <Marker key={p.id} position={[p.location.lat, p.location.lng]} title={p.name} alt={p.name}>
            <ProviderPopup provider={p} />
          </Marker>
        ),
      )}
    </MapContainer>
  )
}

// ---------- One provider ----------

export function ProviderLocationMap({ location, name }: { location: GeoLocation; name: string }) {
  const center = toTuple(location)
  return (
    <MapContainer center={center} zoom={location.approximate ? 13 : 16} scrollWheelZoom={false} className="map">
      <Tiles />
      {location.approximate ? (
        <Circle center={center} radius={APPROX_RADIUS_M} pathOptions={APPROX_STYLE} />
      ) : (
        <Marker position={center} title={name} alt={name} />
      )}
    </MapContainer>
  )
}

// ---------- Pin picker ----------

function ClickToPlace({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({
    click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }),
  })
  return null
}

function FollowValue({ value }: { value: LatLng | null }) {
  const map = useMap()
  useEffect(() => {
    if (!value) return
    const ll = L.latLng(value.lat, value.lng)
    if (!map.getBounds().pad(-0.1).contains(ll)) map.setView(ll, Math.max(map.getZoom(), 15))
  }, [map, value])
  return null
}

function MapHandle({ onReady }: { onReady: (map: L.Map) => void }) {
  const map = useMap()
  useEffect(() => onReady(map), [map, onReady])
  return null
}

export function PinPicker({
  value,
  onChange,
  approximate = false,
}: {
  value: LatLng | null
  onChange: (p: LatLng) => void
  approximate?: boolean
}) {
  const [map, setMap] = useState<L.Map | null>(null)
  const center = toTuple(value ?? DEFAULT_CENTER)
  const round = (p: LatLng) => ({ lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 })

  return (
    <div className="pin-picker">
      <MapContainer center={center} zoom={value ? 16 : DEFAULT_ZOOM} className="map map--picker">
        <Tiles />
        <MapHandle onReady={setMap} />
        <ClickToPlace onPick={(p) => onChange(round(p))} />
        <FollowValue value={value} />
        {value && approximate && (
          <Circle center={toTuple(value)} radius={APPROX_RADIUS_M} pathOptions={APPROX_STYLE} interactive={false} />
        )}
        {value && (
          <Marker
            position={toTuple(value)}
            draggable
            title="Your location (drag to adjust)"
            alt="Your location"
            eventHandlers={{
              dragend: (e) => {
                const ll = (e.target as L.Marker).getLatLng()
                onChange(round({ lat: ll.lat, lng: ll.lng }))
              },
            }}
          />
        )}
      </MapContainer>
      <button
        type="button"
        className="btn btn--small btn--ghost"
        disabled={!map}
        onClick={() => {
          if (!map) return
          const c = map.getCenter()
          onChange(round({ lat: c.lat, lng: c.lng }))
        }}
      >
        Put the pin in the middle of the map
      </button>
    </div>
  )
}
