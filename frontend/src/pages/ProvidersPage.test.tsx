import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { makeProvider } from '../test/fixtures'
import { mockFetch, mockGeolocation, renderAt } from '../test/utils'
import { ProvidersPage } from './ProvidersPage'

vi.mock('../components/map', () => import('../test/mapMock'))

const shop = makeProvider({ id: 's1', name: 'Anna Bakery', type: 'shop', location: { lat: 9.2, lng: 76.6, approximate: false } })
const skill = makeProvider({ id: 'k1', name: 'Ravi Plumbing Works', type: 'skill' })

function setup() {
  const urls: string[] = []
  const fetchMock = mockFetch({
    'GET /api/categories': () => ({ body: [{ id: 1, slug: 'plumbing', name: 'Plumbing', kind: 'service', providerCount: 1 }] }),
    'GET /api/providers': ({ url }) => {
      urls.push(url)
      const near = url.includes('lat=')
      return {
        body: {
          items: [
            { ...shop, distanceKm: near ? 1.2 : null },
            { ...skill, distanceKm: near ? 3.4 : null },
          ],
          total: 2,
          page: 1,
          pageSize: 20,
        },
      }
    },
  })
  const last = () => new URLSearchParams(urls[urls.length - 1].split('?')[1])
  return { fetchMock, urls, last }
}

describe('ProvidersPage', () => {
  it('builds the query from the filters', async () => {
    const user = userEvent.setup()
    const { urls, last } = setup()
    renderAt('/providers', '/providers', <ProvidersPage />)
    expect(await screen.findByText('Anna Bakery')).toBeInTheDocument()
    expect(last().get('sort')).toBe('relevance')

    await user.click(screen.getByText('Filters'))
    await user.selectOptions(screen.getByLabelText('Shop or skill'), 'shop')
    await waitFor(() => expect(last().get('type')).toBe('shop'))
    await user.click(screen.getByLabelText('Verified providers only'))
    await waitFor(() => expect(last().get('verifiedOnly')).toBe('true'))
    await user.selectOptions(screen.getByLabelText('Minimum rating'), '4')
    await waitFor(() => expect(last().get('minRating')).toBe('4'))
    await user.selectOptions(screen.getByLabelText('Kind'), 'craft')
    await waitFor(() => expect(last().get('kind')).toBe('craft'))
    await user.selectOptions(screen.getByLabelText('Sort by'), 'rating_asc')
    await waitFor(() => expect(last().get('sort')).toBe('rating_asc'))
    await user.selectOptions(screen.getByLabelText('Category'), '1')
    await waitFor(() => expect(last().get('categoryId')).toBe('1'))

    // The URL keeps the filters (shareable, back button works).
    expect(screen.getByTestId('location').textContent).toContain('type=shop')
    expect(screen.getByTestId('location').textContent).toContain('verified=1')
    expect(urls.every((u) => !u.includes('lat='))).toBe(true)
  })

  it('"Near me" sends lat/lng/radius, sorts by distance and shows distances', async () => {
    const user = userEvent.setup()
    mockGeolocation({ lat: 9.18, lng: 76.63 })
    const { last } = setup()
    renderAt('/providers', '/providers', <ProvidersPage />)
    await screen.findByText('Anna Bakery')

    // "Nearest first" only appears once near me is on.
    expect(screen.queryByRole('option', { name: 'Nearest first' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /near me/i }))
    expect(screen.getByRole('button', { name: /near me/i })).toHaveAttribute('aria-pressed', 'true')

    await waitFor(() => expect(last().get('lat')).toBe('9.18'))
    expect(last().get('lng')).toBe('76.63')
    expect(last().get('radiusKm')).toBe('10')
    expect(last().get('sort')).toBe('distance')
    expect(await screen.findByText('1.2 km away')).toBeInTheDocument()
    expect(screen.getByText('about 3.4 km away')).toBeInTheDocument()
    expect(screen.getByLabelText('Sort by')).toHaveValue('distance')

    await user.selectOptions(screen.getByLabelText('Within'), '5')
    await waitFor(() => expect(last().get('radiusKm')).toBe('5'))
    expect(screen.getByLabelText('Within')).toHaveDisplayValue('5 km')
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(expect.arrayContaining(['1 km', '2 km', '5 km', '10 km', '25 km', '50 km']))

    // Turning it off drops the position again.
    await user.click(screen.getByRole('button', { name: /near me/i }))
    await waitFor(() => expect(last().has('lat')).toBe(false))
    expect(last().has('radiusKm')).toBe(false)
    expect(last().get('sort')).toBe('relevance')
  })

  it('turns "near me" off with a friendly message when location is denied', async () => {
    const user = userEvent.setup()
    mockGeolocation({ code: 1 })
    const { last } = setup()
    renderAt('/providers', '/providers', <ProvidersPage />)
    await screen.findByText('Anna Bakery')
    await user.click(screen.getByRole('button', { name: /near me/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/permission was denied/i)
    await waitFor(() => expect(screen.getByRole('button', { name: /near me/i })).toHaveAttribute('aria-pressed', 'false'))
    expect(last().has('lat')).toBe(false)
  })

  it('shows results on a map: pins for shops, circles for skills', async () => {
    const user = userEvent.setup()
    setup()
    renderAt('/providers', '/providers', <ProvidersPage />)
    await screen.findByText('Anna Bakery')
    await user.click(screen.getByRole('button', { name: 'Map' }))
    expect(screen.getByRole('button', { name: 'Map' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('map-pin')).toHaveTextContent('Anna Bakery')
    expect(screen.getByTestId('map-circle')).toHaveTextContent('Ravi Plumbing Works')
    expect(screen.getByTestId('location').textContent).toContain('view=map')
  })
})
