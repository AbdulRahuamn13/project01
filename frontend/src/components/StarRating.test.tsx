import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StarRating } from './StarRating'

describe('StarRating', () => {
  it('shows the average and review count with an accessible label', () => {
    render(<StarRating value={4.46} count={12} />)
    const img = screen.getByRole('img', { name: 'Rated 4.5 out of 5, 12 reviews' })
    expect(img).toHaveTextContent('4.5')
    expect(img).toHaveTextContent('(12)')
  })

  it('uses the singular for one review', () => {
    render(<StarRating value={5} count={1} />)
    expect(screen.getByRole('img', { name: 'Rated 5.0 out of 5, 1 review' })).toBeInTheDocument()
  })

  it('says "No reviews yet" when the count is zero', () => {
    render(<StarRating value={0} count={0} />)
    expect(screen.getByText('No reviews yet')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('fills the stars proportionally and clamps out-of-range values', () => {
    const { container } = render(<StarRating value={7} />)
    const fill = container.querySelector<HTMLElement>('.stars__fill')
    expect(fill?.style.width).toBe('100%')
    expect(screen.getByRole('img', { name: 'Rated 5.0 out of 5' })).toBeInTheDocument()
  })
})
