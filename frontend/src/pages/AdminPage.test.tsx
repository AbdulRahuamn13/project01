import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { User, VerificationRequest } from '../api'
import { callsTo, mockFetch, renderAt, signInStored, testUser } from '../test/utils'
import { AdminPage } from './AdminPage'

vi.mock('../components/map', () => import('../test/mapMock'))

const admin: User = { ...testUser, role: 'admin' }
const stats = { users: 10, providers: 5, verifiedProviders: 2, reviews: 30, pendingVerifications: 1, openReports: 0 }
const request: VerificationRequest = {
  id: 'v1',
  providerId: 'p7',
  providerName: 'Lakshmi Tailoring',
  status: 'pending',
  message: 'Running since 2010, licence attached.',
  evidenceUrls: ['/uploads/2026/12/licence.jpg'],
  adminNote: null,
  createdAt: '2026-12-10T10:00:00Z',
  decidedAt: null,
}

describe('AdminPage', () => {
  it('approves a pending verification request with a note', async () => {
    const user = userEvent.setup()
    signInStored(admin)
    const fetchMock = mockFetch({
      'GET /api/me': () => ({ body: admin }),
      'GET /api/admin/stats': () => ({ body: stats }),
      'GET /api/admin/verification-requests': ({ url }) => {
        expect(url).toContain('status=pending')
        return { body: [request] }
      },
      'POST /api/admin/verification-requests/v1/decision': ({ body }) => {
        expect(body).toEqual({ approve: true, note: 'Looks good' })
        return { body: { ...request, status: 'approved', adminNote: 'Looks good', decidedAt: '2026-12-11T10:00:00Z' } }
      },
    })
    renderAt('/admin?tab=verification', '/admin', <AdminPage />)

    expect(await screen.findByRole('tab', { name: /verification/i })).toHaveAttribute('aria-selected', 'true')
    const card = (await screen.findByRole('link', { name: 'Lakshmi Tailoring' })).closest('li')!
    expect(within(card).getByText('Running since 2010, licence attached.')).toBeInTheDocument()

    // Evidence opens in the lightbox.
    await user.click(within(card).getByRole('button', { name: 'Open photo 1 of 1' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', '/uploads/2026/12/licence.jpg')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.type(within(card).getByLabelText('Note to the provider (optional)'), 'Looks good')
    await user.click(within(card).getByRole('button', { name: 'Approve Lakshmi Tailoring' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Lakshmi Tailoring: approved and marked verified.')
    expect(screen.queryByRole('link', { name: 'Lakshmi Tailoring' })).not.toBeInTheDocument()
    expect(screen.getByText('Nothing waiting. All caught up!')).toBeInTheDocument()
    expect(callsTo(fetchMock, 'POST', '/api/admin/verification-requests/v1/decision')).toHaveLength(1)
    // Badges refresh after a decision.
    await waitFor(() => expect(callsTo(fetchMock, 'GET', '/api/admin/stats').length).toBeGreaterThanOrEqual(2))
  })

  it('switches tabs with the keyboard and shows the overview numbers', async () => {
    const user = userEvent.setup()
    signInStored(admin)
    mockFetch({
      'GET /api/me': () => ({ body: admin }),
      'GET /api/admin/stats': () => ({ body: stats }),
      'GET /api/admin/reports': () => ({ body: [] }),
    })
    renderAt('/admin', '/admin', <AdminPage />)
    expect(await screen.findByText('Verification requests waiting')).toBeInTheDocument()
    expect(screen.getByText('30')).toBeInTheDocument()

    screen.getByRole('tab', { name: 'Overview' }).focus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Reports' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('No open reports.')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/admin?tab=reports')
  })

  it('keeps non-admins out', async () => {
    signInStored(testUser)
    const fetchMock = mockFetch({ 'GET /api/me': () => ({ body: testUser }) })
    renderAt('/admin', '/admin', <AdminPage />)
    expect(await screen.findByRole('heading', { name: 'Admins only' })).toBeInTheDocument()
    expect(callsTo(fetchMock, 'GET', '/api/admin/stats')).toHaveLength(0)
  })
})
