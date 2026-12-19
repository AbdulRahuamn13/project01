// Lazy wrappers so Leaflet (and its CSS) only loads on pages that show a map.
import { lazy, Suspense, type ComponentProps } from 'react'

const leaflet = () => import('./LeafletMaps')
const LazyResultsMap = lazy(() => leaflet().then((m) => ({ default: m.ResultsMap })))
const LazyProviderLocationMap = lazy(() => leaflet().then((m) => ({ default: m.ProviderLocationMap })))
const LazyPinPicker = lazy(() => leaflet().then((m) => ({ default: m.PinPicker })))

function MapFallback() {
  return (
    <div className="map map--loading" role="status">
      Loading map…
    </div>
  )
}

export function ResultsMap(props: ComponentProps<typeof LazyResultsMap>) {
  return (
    <Suspense fallback={<MapFallback />}>
      <LazyResultsMap {...props} />
    </Suspense>
  )
}

export function ProviderLocationMap(props: ComponentProps<typeof LazyProviderLocationMap>) {
  return (
    <Suspense fallback={<MapFallback />}>
      <LazyProviderLocationMap {...props} />
    </Suspense>
  )
}

export function PinPicker(props: ComponentProps<typeof LazyPinPicker>) {
  return (
    <Suspense fallback={<MapFallback />}>
      <LazyPinPicker {...props} />
    </Suspense>
  )
}
