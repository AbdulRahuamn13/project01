import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { ProviderDetail, Review } from '../api'
import { TOKEN_KEY } from '../auth/context'
import { makeDetail, makeReview } from '../test/fixtures'
import { mockFetch, renderAt, signInStored, testUser } from '../test/utils'
import { ProviderDetailPage } from './ProviderDetailPage'

vi.mock('../components/map', () => import('../test/mapMock'))

const provider: ProviderDetail = makeDetail({
  id: 'p1',
  name: 'Sree Electricals',
  categoryId: 2,
  categoryName: 'Electrician',
  area: 'Charummoodu',
  maskedPhone: '+91 94xxxxxx21',
  averageRating: 4,
  reviewCount: 1,
  description: 'Wiring and repairs.',
  ratingBreakdown: { '1': 0, '2': 0, '3': 0, '4': 1, '5': 0 },
})

const review: Review = makeReview()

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
    const mine: Review = makeReview({ id: 'r2', rating: 5, comment: 'Excellent', authorName: 'Ravi', createdAt: '2026-12-10T10:00:00Z', isMine: true })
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

  it('shows v2 details: badges, gallery with lightbox, shop map + address, breakdown and owner replies', async () => {
    const user = userEvent.setup()
    const shop = {
      ...provider,
      type: 'shop' as const,
      isVerified: true,
      address: '12 Market Road, Charummoodu',
      location: { lat: 9.1, lng: 76.6, approximate: false },
      images: [
        { id: 'i1', url: '/uploads/a.jpg', caption: 'Front counter' },
        { id: 'i2', url: '/uploads/b.jpg', caption: null },
      ],
    }
    const withReply = makeReview({ ownerReply: { text: 'Thanks for coming!', createdAt: '2026-12-03T10:00:00Z' }, imageUrls: ['/uploads/r.jpg'] })
    mockFetch({
      'GET /api/providers/p1': () => ({ body: shop }),
      'GET /api/providers/p1/reviews': () => ({ body: { items: [withReply], total: 1, page: 1, pageSize: 10 } }),
    })
    renderDetail()
    expect(await screen.findByRole('heading', { name: 'Sree Electricals' })).toBeInTheDocument()
    expect(screen.getByText('Verified')).toBeInTheDocument()
    expect(screen.getByText('Shop')).toBeInTheDocument()
    expect(screen.getByText('12 Market Road, Charummoodu')).toBeInTheDocument()
    expect(await screen.findByTestId('provider-map')).toHaveTextContent('exact pin')
    expect(screen.getByRole('list', { name: 'Rating breakdown' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open photo 1 of 2: Front counter' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('img', { name: 'Front counter' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Next →' }))
    expect(within(dialog).getByText('2 / 2')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    expect(await screen.findByText('Thanks for coming!')).toBeInTheDocument()
    expect(screen.getByText('Reply from the provider')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Photos from User 3210' })).toBeInTheDocument()
  })

  it('shows an approximate circle (and no address) for skill providers', async () => {
    mockFetch(baseRoutes())
    renderDetail()
    expect(await screen.findByTestId('provider-map')).toHaveTextContent('approximate area')
    expect(screen.getByText(/only an approximate area/i)).toBeInTheDocument()
  })

  it('sorts and filters reviews through the API', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch(baseRoutes())
    renderDetail()
    await screen.findByText('Good work')
    await user.selectOptions(screen.getByLabelText('Sort reviews'), 'lowest')
    await user.click(screen.getByLabelText('With photos only'))
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('/reviews'))
      expect(urls[urls.length - 1]).toContain('sort=lowest')
      expect(urls[urls.length - 1]).toContain('withImages=true')
    })
  })

  it('reports a review with a reason', async () => {
    const user = userEvent.setup()
    signInStored(testUser)
    mockFetch({
      ...baseRoutes(),
      'POST /api/reviews/r1/report': ({ body }) => {
        expect(body).toEqual({ reason: 'Fake review' })
        return { status: 204 }
      },
    })
    window.prompt = () => 'Fake review'
    renderDetail()
    await user.click(await screen.findByRole('button', { name: 'Report review by User 3210' }))
    expect(await screen.findByText(/thanks for reporting/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Report review by User 3210' })).toBeDisabled()
  })

  it('explains when the review was already reported (409)', async () => {
    const user = userEvent.setup()
    signInStored(testUser)
    mockFetch({
      ...baseRoutes(),
      'POST /api/reviews/r1/report': () => ({ status: 409, body: { title: 'Conflict', status: 409 } }),
    })
    window.prompt = () => 'Spam'
    renderDetail()
    await user.click(await screen.findByRole('button', { name: 'Report review by User 3210' }))
    expect(await screen.findByText('You have already reported this review.')).toBeInTheDocument()
  })

  it('lets the author edit their review', async () => {
    const user = userEvent.setup()
    signInStored(testUser)
    const mine = makeReview({ id: 'r3', rating: 2, comment: 'Late', isMine: true })
    mockFetch({
      ...baseRoutes(),
      'GET /api/providers/p1/reviews': () => ({ body: { items: [mine], total: 1, page: 1, pageSize: 10 } }),
      'PUT /api/reviews/r3': ({ body }) => {
        expect(body).toEqual({ rating: 4, comment: 'Late but good', imageUrls: [] })
        return { body: { ...mine, rating: 4, comment: 'Late but good', updatedAt: '2026-12-12T10:00:00Z' } }
      },
    })
    renderDetail()
    await user.click(await screen.findByRole('button', { name: 'Edit your review' }))
    await user.click(screen.getByRole('radio', { name: /4 stars/ }))
    await user.type(screen.getByLabelText('Comment (optional)'), ' but good')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Late but good')).toBeInTheDocument()
    expect(screen.getByText(/edited/)).toBeInTheDocument()
  })
})
