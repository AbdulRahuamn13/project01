import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { ProviderDetail, Review } from '../api'
import { TOKEN_KEY } from '../auth/context'
import { mockFetch, renderAt, signInStored, testUser } from '../test/utils'
import { ProviderDetailPage } from './ProviderDetailPage'

const provider: ProviderDetail = {
  id: 'p1',
  name: 'Sree Electricals',
  categoryId: 2,
  categoryName: 'Electrician',
  area: 'Charummoodu',
  maskedPhone: '+91 94xxxxxx21',
  averageRating: 4,
  reviewCount: 1,
  description: 'Wiring and repairs.',
  createdAt: '2026-12-01T10:00:00Z',
}

const review: Review = {
  id: 'r1',
  rating: 4,
  comment: 'Good work',
  authorName: 'User 3210',
  createdAt: '2026-12-02T10:00:00Z',
  isMine: false,
}

function baseRoutes() {
  return {
    'GET /api/providers/p1': () => ({ body: provider }),
    'GET /api/providers/p1/reviews': () => ({ body: { items: [review], total: 1, page: 1, pageSize: 10 } }),
    'GET /api/me': () => ({ body: testUser }),
  }
}

function renderDetail(path = '/providers/p1') {
  return renderAt(path, '/providers/:id', <ProviderDetailPage />, <Route path="/login" element={<div>Login page</div>} />)
}

describe('ProviderDetailPage', () => {
  it('shows provider info and reviews without signing in', async () => {
    mockFetch(baseRoutes())
    renderDetail()
    expect(await screen.findByRole('heading', { name: 'Sree Electricals' })).toBeInTheDocument()
    expect(screen.getByText('Wiring and repairs.')).toBeInTheDocument()
    expect(await screen.findByText('Good work')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in to review' })).toHaveAttribute(
      'href',
      `/login?returnTo=${encodeURIComponent('/providers/p1?action=review')}`,
    )
  })

  it('sends signed-out users to login when they tap "Show number"', async () => {
    const user = userEvent.setup()
    mockFetch(baseRoutes())
    renderDetail()
    await user.click(await screen.findByRole('button', { name: 'Show number / Call' }))
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        `/login?returnTo=${encodeURIComponent('/providers/p1?action=call')}`,
      ),
    )
  })

  it('shows a tel: link for signed-in users', async () => {
    const user = userEvent.setup()
    signInStored(testUser)
    mockFetch({ ...baseRoutes(), 'GET /api/providers/p1/phone': () => ({ body: { phone: '+919400000021' } }) })
    renderDetail()
    await user.click(await screen.findByRole('button', { name: 'Show number / Call' }))
    expect(await screen.findByRole('link', { name: /call \+919400000021/i })).toHaveAttribute('href', 'tel:+919400000021')
  })

  it('reveals the number automatically after returning from login (?action=call)', async () => {
    signInStored(testUser)
    mockFetch({ ...baseRoutes(), 'GET /api/providers/p1/phone': () => ({ body: { phone: '+919400000021' } }) })
    renderDetail('/providers/p1?action=call')
    expect(await screen.findByRole('link', { name: /call \+919400000021/i })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/providers\/p1$/))
  })

  it('shows a friendly message when the user already reviewed (409)', async () => {
    const user = userEvent.setup()
    signInStored(testUser)
    mockFetch({
      ...baseRoutes(),
      'POST /api/providers/p1/reviews': () => ({ status: 409, body: { title: 'Conflict', status: 409 } }),
    })
    renderDetail()
    await user.click(await screen.findByRole('radio', { name: /5 stars/i }))
    await user.click(screen.getByRole('button', { name: 'Post review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You have already reviewed this provider.')
  })

  it("shows a friendly message when reviewing one's own listing (400)", async () => {
    const user = userEvent.setup()
    signInStored(testUser)
    mockFetch({
      ...baseRoutes(),
      'POST /api/providers/p1/reviews': () => ({ status: 400, body: { title: 'Bad Request', status: 400 } }),
    })
    renderDetail()
    await user.click(await screen.findByRole('radio', { name: /3 stars/i }))
    await user.click(screen.getByRole('button', { name: 'Post review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("You can't review your own listing.")
  })

  it('posts a review and lets the author delete it', async () => {
    const user = userEvent.setup()
    signInStored(testUser)
    const mine: Review = { id: 'r2', rating: 5, comment: 'Excellent', authorName: 'Ravi', createdAt: '2026-12-10T10:00:00Z', isMine: true }
    mockFetch({
      ...baseRoutes(),
      'POST /api/providers/p1/reviews': ({ body }) => {
        expect(body).toEqual({ rating: 5, comment: 'Excellent' })
        return { status: 201, body: mine }
      },
      'DELETE /api/reviews/r2': () => ({ status: 204 }),
    })
    window.confirm = () => true
    renderDetail()
    await user.click(await screen.findByRole('radio', { name: /5 stars/i }))
    await user.type(screen.getByLabelText('Comment (optional)'), 'Excellent')
    await user.click(screen.getByRole('button', { name: 'Post review' }))

    expect(await screen.findByText('Thanks! Your review has been posted.')).toBeInTheDocument()
    expect(screen.getByText('Excellent')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete your review' }))
    await waitFor(() => expect(screen.queryByText('Excellent')).not.toBeInTheDocument())
  })

  it('clears the session when the API answers 401', async () => {
    const user = userEvent.setup()
    signInStored(testUser)
    mockFetch({
      ...baseRoutes(),
      'GET /api/providers/p1/phone': () => ({ status: 401, body: { title: 'Unauthorized', status: 401 } }),
    })
    renderDetail()
    await user.click(await screen.findByRole('button', { name: 'Show number / Call' }))
    await waitFor(() => expect(localStorage.getItem(TOKEN_KEY)).toBeNull())
    expect(await screen.findByRole('link', { name: 'Sign in to review' })).toBeInTheDocument()
  })
})
