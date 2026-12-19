import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { makeProvider } from '../../test/fixtures'
import { PinPicker, ProviderLocationMap, ResultsMap } from './LeafletMaps'

// Smoke tests: the real Leaflet components mount in jsdom without throwing.
describe('Leaflet maps (smoke)', () => {
  it('renders the results map with OSM attribution, pins and approximate circles', () => {
    const { container } = render(
      <MemoryRouter>
        <ResultsMap
          providers={[
            makeProvider({ id: 'a', name: 'Shop A', type: 'shop', location: { lat: 9.18, lng: 76.63, approximate: false } }),
            makeProvider({ id: 'b', name: 'Skill B', location: { lat: 9.2, lng: 76.6, approximate: true } }),
          ]}
          me={{ lat: 9.19, lng: 76.62 }}
        />
      </MemoryRouter>,
    )
    expect(container.querySelector('.leaflet-container')).not.toBeNull()
    expect(container.querySelector('.leaflet-control-attribution')?.textContent).toContain('OpenStreetMap')
    expect(container.querySelectorAll('.leaflet-marker-icon')).toHaveLength(1)
  })

  it('renders the single-provider map and the pin picker', () => {
    render(
      <>
        <ProviderLocationMap location={{ lat: 9.18, lng: 76.63, approximate: false }} name="Shop A" />
        <PinPicker value={{ lat: 9.18, lng: 76.63 }} onChange={() => {}} approximate />
      </>,
    )
    expect(screen.getByRole('button', { name: 'Put the pin in the middle of the map' })).toBeInTheDocument()
  })
})
