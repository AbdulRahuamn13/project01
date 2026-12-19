import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { ProviderSummary } from '../api'
import { ProviderCard } from './ProviderCard'

const provider: ProviderSummary = {
  id: 'abc-123',
  name: 'Ravi Plumbing Works',
  categoryId: 1,
  categoryName: 'Plumbing',
  area: 'Nooranad',
  maskedPhone: '+91 98xxxxxx10',
  averageRating: 4.5,
  reviewCount: 12,
}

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
})
