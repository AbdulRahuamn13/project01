import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { Category, User } from '../api'
import { USER_KEY } from '../auth/context'
import { OnboardingGate } from '../components/OnboardingGate'
import { makeDetail } from '../test/fixtures'
import { callsTo, mockFetch, mockGeolocation, renderAt, signInStored, testUser } from '../test/utils'
import { OnboardingPage } from './OnboardingPage'

vi.mock('../components/map', () => import('../test/mapMock'))

const newUser: User = { ...testUser, name: null, onboarded: false }

const categories: Category[] = [
  { id: 1, slug: 'plumbing', name: 'Plumbing', kind: 'service', providerCount: 3 },
  { id: 2, slug: 'electrician', name: 'Electrician', kind: 'service', providerCount: 2 },
  { id: 3, slug: 'bakery', name: 'Bakery', kind: 'shop', providerCount: 1 },
  { id: 4, slug: 'pottery', name: 'Pottery', kind: 'craft', providerCount: 0 },
]

function renderOnboarding(path = '/onboarding?returnTo=%2Fproviders%2Fp9') {
  return renderAt(path, '/onboarding', <OnboardingPage />, <Route path="/merchant" element={<div>Merchant panel page</div>} />)
}

describe('OnboardingPage', () => {
  it('user path: "I\'m looking for providers" saves the answer, offers the optional name, then returns', async () => {
    const user = userEvent.setup()
    signInStored(newUser)
    const fetchMock = mockFetch({
      'GET /api/me': () => ({ body: newUser }),
      'POST /api/me/onboarding': ({ body }) => {
        expect(body).toEqual({ as: 'user' })
        return { body: { ...newUser, onboarded: true } }
      },
      'PUT /api/me': ({ body }) => ({ body: { ...newUser, onboarded: true, name: (body as { name: string }).name } }),
    })
    renderOnboarding()

    expect(screen.getByRole('heading', { name: 'What brings you here?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /I'm looking for providers/ }))

    await user.type(await screen.findByLabelText('Your name (optional)'), 'Anu')
    await user.click(screen.getByRole('button', { name: 'Save and continue' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/providers/p9'))
    expect(callsTo(fetchMock, 'POST', '/api/me/onboarding')).toHaveLength(1)
    const stored = JSON.parse(localStorage.getItem(USER_KEY) ?? 'null') as User
    expect(stored.onboarded).toBe(true)
    expect(stored.name).toBe('Anu')
  })

  it('provider path: category (searchable) → skill → details with location → creates the listing', async () => {
    const user = userEvent.setup()
    signInStored(newUser)
    mockGeolocation({ lat: 9.181234, lng: 76.634567 })
    let posted: unknown = null
    let me: User = newUser
    const fetchMock = mockFetch({
      'GET /api/me': () => ({ body: me }),
      'GET /api/categories': () => ({ body: categories }),
      'POST /api/providers': ({ body }) => {
        posted = body
        me = { ...newUser, onboarded: true, providerId: 'new-1' }
        return { status: 201, body: makeDetail({ id: 'new-1', name: 'Anu Electric' }) }
      },
    })
    renderOnboarding()

    await user.click(screen.getByRole('button', { name: /I'm a provider/ }))
    expect(await screen.findByRole('heading', { name: 'What do you offer?' })).toBeInTheDocument()
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument()

    // All categories, grouped by kind.
    expect(await screen.findByRole('group', { name: 'Services' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Shops' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Crafts & art' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(4)

    // The search narrows the list.
    await user.type(screen.getByLabelText('Search categories'), 'elec')
    expect(screen.getAllByRole('radio')).toHaveLength(1)
    const next = screen.getByRole('button', { name: 'Next' })
    expect(next).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Electrician' }))
    await user.click(next)

    expect(await screen.findByRole('heading', { name: 'Do you have a shop, or do you share a skill?' })).toBeInTheDocument()
    expect(screen.getByText(/only an approximate area/i)).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /I share a skill/ }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('heading', { name: 'Almost done' })).toBeInTheDocument()
    // Skills don't get an address field.
    expect(screen.queryByLabelText(/address/i)).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Your name or business name'), 'Anu Electric')
    await user.type(screen.getByLabelText('Area / locality'), 'Nooranad')

    // Location is required.
    await user.click(screen.getByRole('button', { name: 'Create my listing' }))
    expect(screen.getByText(/please set your location/i)).toBeInTheDocument()
    expect(callsTo(fetchMock, 'POST', '/api/providers')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: /use my current location/i }))
    expect(await screen.findByText('Pin set at 9.18123, 76.63457.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create my listing' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/merchant'))
    expect(posted).toEqual({
      name: 'Anu Electric',
      categoryId: 2,
      type: 'skill',
      phone: '+919876543210',
      area: 'Nooranad',
      lat: 9.181234,
      lng: 76.634567,
    })
    const stored = JSON.parse(localStorage.getItem(USER_KEY) ?? 'null') as User
    expect(stored.providerId).toBe('new-1')
    expect(stored.onboarded).toBe(true)
  })

  it('shows a friendly message when location permission is denied, and the map pin still works', async () => {
    const user = userEvent.setup()
    signInStored({ ...testUser, onboarded: true })
    mockGeolocation({ code: 1 })
    mockFetch({
      'GET /api/me': () => ({ body: { ...testUser, onboarded: true } }),
      'GET /api/categories': () => ({ body: categories }),
    })
    renderAt('/become-provider', '/become-provider', <OnboardingPage startAs="provider" />)

    await user.click(await screen.findByRole('radio', { name: 'Bakery' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('radio', { name: /I have a shop/ }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    // Shops get the optional address field.
    expect(await screen.findByLabelText('Shop address (optional)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /use my current location/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/permission was denied/i)
    await user.click(screen.getByRole('button', { name: 'Tap map (test)' }))
    expect(screen.getByText('Pin set at 9.20000, 76.60000.')).toBeInTheDocument()
  })

  it('the gate sends signed-in users who have not answered to the question', async () => {
    signInStored(newUser)
    mockFetch({ 'GET /api/me': () => ({ body: newUser }) })
    renderAt(
      '/providers?q=tailor',
      '/providers',
      <OnboardingGate>
        <div>Providers page</div>
      </OnboardingGate>,
      <Route path="/onboarding" element={<div>Onboarding page</div>} />,
    )
    expect(await screen.findByText('Onboarding page')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(`/onboarding?returnTo=${encodeURIComponent('/providers?q=tailor')}`)
  })
})
