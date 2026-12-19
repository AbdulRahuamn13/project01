import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { MerchantStats, Review, User } from '../api'
import { makeDetail, makeReview } from '../test/fixtures'
import { callsTo, mockFetch, renderAt, signInStored, testUser } from '../test/utils'
import { MerchantPage } from './MerchantPage'

vi.mock('../components/map', () => import('../test/mapMock'))

const owner: User = { ...testUser, providerId: 'p1' }
const provider = makeDetail({ id: 'p1', name: 'Anna Bakery', type: 'shop', isMine: true })
const stats: MerchantStats = {
  averageRating: 4,
  reviewCount: 2,
  ratingBreakdown: { '1': 0, '2': 0, '3': 1, '4': 0, '5': 1 },
  reviewsLast30Days: 2,
  unrepliedReviews: 1,
  isVerified: false,
  pendingVerification: false,
}
const unreplied: Review = makeReview({ id: 'r1', rating: 3, comment: 'Cake was dry', authorName: 'Meera' })
const replied: Review = makeReview({
  id: 'r2',
  rating: 5,
  comment: 'Best bread',
  authorName: 'Joseph',
  ownerReply: { text: 'Thank you Joseph!', createdAt: '2026-12-05T10:00:00Z' },
})

function baseRoutes() {
  return {
    'GET /api/me': () => ({ body: owner }),
    'GET /api/me/provider': () => ({ body: provider }),
    'GET /api/me/provider/stats': () => ({ body: stats }),
    'GET /api/providers/p1/reviews': () => ({ body: { items: [unreplied, replied], total: 2, page: 1, pageSize: 20 } }),
  }
}

describe('MerchantPage', () => {
  it('shows the stats on the overview', async () => {
    signInStored(owner)
    mockFetch(baseRoutes())
    renderAt('/merchant', '/merchant', <MerchantPage />)
    expect(await screen.findByRole('heading', { name: 'Anna Bakery' })).toBeInTheDocument()
    expect(await screen.findByText('Waiting for your reply')).toBeInTheDocument()
    expect(screen.getByText('4.0')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Rating breakdown' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reply to 1 review' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View public page' })).toHaveAttribute('href', '/providers/p1')
  })

  it('replies to a review, edits the reply and deletes it', async () => {
    const user = userEvent.setup()
    signInStored(owner)
    window.confirm = () => true
    const fetchMock = mockFetch({
      ...baseRoutes(),
      'POST /api/reviews/r1/reply': ({ body }) => ({
        body: { ...unreplied, ownerReply: { text: (body as { text: string }).text, createdAt: '2026-12-12T10:00:00Z' } },
      }),
      'DELETE /api/reviews/r1/reply': () => ({ status: 204 }),
    })
    renderAt('/merchant?tab=reviews', '/merchant', <MerchantPage />)

    const card = (await screen.findByText('Cake was dry')).closest('li')!
    // The already-answered review shows its reply with edit/delete.
    const other = screen.getByText('Best bread').closest('li')!
    expect(within(other).getByText('Thank you Joseph!')).toBeInTheDocument()
    expect(within(other).getByRole('button', { name: 'Edit reply' })).toBeInTheDocument()

    // "Needs a reply" filter.
    await user.click(screen.getByLabelText('Needs a reply'))
    expect(screen.queryByText('Best bread')).not.toBeInTheDocument()
    await user.click(screen.getByLabelText('Needs a reply'))

    await user.type(within(card).getByLabelText('Reply to this review'), 'Sorry Meera, we will do better.')
    await user.click(within(card).getByRole('button', { name: 'Post reply' }))

    expect(await within(card).findByText('Sorry Meera, we will do better.')).toBeInTheDocument()
    expect(callsTo(fetchMock, 'POST', '/api/reviews/r1/reply')[0][1]?.body).toBe(JSON.stringify({ text: 'Sorry Meera, we will do better.' }))
    // Stats are refreshed so the "unreplied" count updates.
    await waitFor(() => expect(callsTo(fetchMock, 'GET', '/api/me/provider/stats').length).toBeGreaterThanOrEqual(2))

    // Edit.
    await user.click(within(card).getByRole('button', { name: 'Edit reply' }))
    const box = within(card).getByLabelText('Edit your reply')
    expect(box).toHaveValue('Sorry Meera, we will do better.')
    await user.clear(box)
    await user.type(box, 'Sorry! Next cake is on us.')
    await user.click(within(card).getByRole('button', { name: 'Save reply' }))
    expect(await within(card).findByText('Sorry! Next cake is on us.')).toBeInTheDocument()
    expect(callsTo(fetchMock, 'POST', '/api/reviews/r1/reply')).toHaveLength(2)

    // Delete.
    await user.click(within(card).getByRole('button', { name: 'Delete reply' }))
    expect(await within(card).findByLabelText('Reply to this review')).toHaveValue('')
    expect(callsTo(fetchMock, 'DELETE', '/api/reviews/r1/reply')).toHaveLength(1)
  })

  it('asks people without a listing to become a provider', async () => {
    signInStored(testUser)
    mockFetch({
      'GET /api/me': () => ({ body: testUser }),
      'GET /api/me/provider': () => ({ status: 404, body: { title: 'Not Found', status: 404 } }),
    })
    renderAt('/merchant', '/merchant', <MerchantPage />)
    expect(await screen.findByRole('link', { name: 'Become a provider' })).toHaveAttribute('href', '/become-provider')
  })

  it('sends a verification request with proof photos', async () => {
    const user = userEvent.setup()
    signInStored(owner)
    let sent: unknown = null
    mockFetch({
      ...baseRoutes(),
      'GET /api/providers/p1/verification-requests': () => ({ body: [] }),
      'POST /api/uploads': () => ({ status: 201, body: { url: '/uploads/2026/12/proof.jpg' } }),
      'POST /api/providers/p1/verification-requests': ({ body }) => {
        sent = body
        return {
          status: 201,
          body: { id: 'v9', providerId: 'p1', providerName: 'Anna Bakery', status: 'pending', message: 'FSSAI licence', evidenceUrls: ['/uploads/2026/12/proof.jpg'], adminNote: null, createdAt: '2026-12-12T10:00:00Z', decidedAt: null },
        }
      },
    })
    renderAt('/merchant?tab=verification', '/merchant', <MerchantPage />)
    expect(await screen.findByText('Not verified')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Send request' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/at least one photo/i)

    await user.type(screen.getByLabelText('Message to our team (optional)'), 'FSSAI licence')
    await user.upload(screen.getByLabelText('Proof photos'), new File(['x'], 'proof.jpg', { type: 'image/jpeg' }))
    await screen.findByRole('img', { name: 'Selected photo 1' })
    await user.click(screen.getByRole('button', { name: 'Send request' }))

    expect(await screen.findByText('Pending review')).toBeInTheDocument()
    expect(sent).toEqual({ message: 'FSSAI licence', evidenceUrls: ['/uploads/2026/12/proof.jpg'] })
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument()
    expect(screen.getByText('Waiting for review')).toBeInTheDocument()
  })
})
