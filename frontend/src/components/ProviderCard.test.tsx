import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { ProviderSummary } from '../api'
import { makeProvider } from '../test/fixtures'
import { ProviderCard } from './ProviderCard'

const provider: ProviderSummary = makeProvider()

function renderCard(p: ProviderSummary) {
  return render(
    <MemoryRouter>
      <ul>
        <ProviderCard provider={p} />
      </ul>
    </MemoryRouter>,
  )
}

describe('ProviderCard', () => {
  it('shows name, category, area, rating and masked phone', () => {
    renderCard(provider)
    expect(screen.getByRole('link', { name: 'Ravi Plumbing Works' })).toHaveAttribute('href', '/providers/abc-123')
    expect(screen.getByText('Plumbing')).toBeInTheDocument()
    expect(screen.getByText('Nooranad')).toBeInTheDocument()
    expect(screen.getByText('+91 98xxxxxx10')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Rated 4.5 out of 5, 12 reviews' })).toBeInTheDocument()
  })

  it('shows "No reviews yet" for a new provider', () => {
    renderCard({ ...provider, averageRating: 0, reviewCount: 0 })
    expect(screen.getByText('No reviews yet')).toBeInTheDocument()
  })

  it('shows the Shop/Skill tag, Verified badge, distance and initials', () => {
    const { container } = renderCard({ ...provider, type: 'shop', isVerified: true, distanceKm: 2.34, location: { lat: 1, lng: 2, approximate: false } })
    expect(screen.getByText('Shop')).toBeInTheDocument()
    expect(screen.getByText('Verified')).toBeInTheDocument()
    expect(screen.getByText('2.3 km away')).toBeInTheDocument()
    expect(container.querySelector('.avatar')).toHaveTextContent('RW')
  })

  it('says "about" for skill providers (approximate location) and shows the profile image', () => {
    const { container } = renderCard({ ...provider, distanceKm: 0.4, profileImageUrl: '/uploads/a.jpg' })
    expect(screen.getByText('Skill')).toBeInTheDocument()
    expect(screen.getByText('about 400 m away')).toBeInTheDocument()
    expect(container.querySelector('.avatar img')).toHaveAttribute('src', '/uploads/a.jpg')
  })
})
