import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { TOKEN_KEY, USER_KEY } from '../auth/context'
import { mockFetch, renderAt, testUser } from '../test/utils'
import { LoginPage } from './LoginPage'

function renderLogin(returnTo = '/providers/abc') {
  return renderAt(`/login?returnTo=${encodeURIComponent(returnTo)}`, '/login', <LoginPage />)
}

describe('LoginPage', () => {
  it('signs in with phone + OTP, stores the session and returns to returnTo', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch({
      'POST /api/auth/otp/request': () => ({
        body: { phone: '+919876543210', expiresInSeconds: 300, devCode: '123456' },
      }),
      'POST /api/auth/otp/verify': ({ body }) => {
        expect(body).toEqual({ phone: '+919876543210', code: '123456' })
        return { body: { token: 'jwt-1', user: testUser } }
      },
    })

    renderLogin()
    await user.type(screen.getByLabelText('Mobile number'), '98765 43210')
    await user.click(screen.getByRole('button', { name: 'Send code' }))

    expect(await screen.findByText(/your code is/i)).toHaveTextContent('123456')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/otp/request',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ phone: '9876543210' }) }),
    )

    await user.type(screen.getByLabelText('6-digit code'), '123456')
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/providers/abc'))
    expect(localStorage.getItem(TOKEN_KEY)).toBe('jwt-1')
    expect(JSON.parse(localStorage.getItem(USER_KEY) ?? 'null')).toEqual(testUser)
  })

  it('shows a friendly message when too many codes were requested (429)', async () => {
    const user = userEvent.setup()
    mockFetch({
      'POST /api/auth/otp/request': () => ({ status: 429, body: { title: 'Too Many Requests', status: 429 } }),
    })
    renderLogin()
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/too many codes/i)
  })

  it('shows an error for a wrong code and stays on the code step', async () => {
    const user = userEvent.setup()
    mockFetch({
      'POST /api/auth/otp/request': () => ({ body: { phone: '+919876543210', expiresInSeconds: 300 } }),
      'POST /api/auth/otp/verify': () => ({ status: 400, body: { title: 'Invalid code', status: 400 } }),
    })
    renderLogin()
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    // No devCode in production responses -> no hint.
    await screen.findByLabelText('6-digit code')
    expect(screen.queryByText(/your code is/i)).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('6-digit code'), '000000')
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/wrong or has expired/i)
    expect(screen.getByTestId('location')).toHaveTextContent('/login')
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('rejects an invalid phone number without calling the API', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch({})
    renderLogin()
    await user.type(screen.getByLabelText('Mobile number'), '12345')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/10-digit/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('offers an optional name step for new users and saves it with PUT /api/me', async () => {
    const user = userEvent.setup()
    const newUser = { ...testUser, name: null }
    mockFetch({
      'POST /api/auth/otp/request': () => ({ body: { phone: '+919876543210', expiresInSeconds: 300, devCode: '654321' } }),
      'POST /api/auth/otp/verify': () => ({ body: { token: 'jwt-2', user: newUser } }),
      'PUT /api/me': ({ body }) => ({ body: { ...newUser, name: (body as { name: string }).name } }),
    })
    renderLogin('/become-provider')
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    await user.type(await screen.findByLabelText('6-digit code'), '654321')
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))

    const nameInput = await screen.findByLabelText('Your name (optional)')
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeInTheDocument()
    await user.type(nameInput, 'Anu')
    await user.click(screen.getByRole('button', { name: 'Save and continue' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/become-provider'))
    expect(JSON.parse(localStorage.getItem(USER_KEY) ?? 'null').name).toBe('Anu')
  })

  it('ignores unsafe returnTo values', async () => {
    const user = userEvent.setup()
    mockFetch({
      'POST /api/auth/otp/request': () => ({ body: { phone: '+919876543210', expiresInSeconds: 300 } }),
      'POST /api/auth/otp/verify': () => ({ body: { token: 'jwt-3', user: testUser } }),
    })
    renderLogin('//evil.example.com')
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    await user.type(await screen.findByLabelText('6-digit code'), '111111')
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'))
  })

  it('sends first-time users (onboarded: false) to the onboarding question, keeping returnTo', async () => {
    const user = userEvent.setup()
    mockFetch({
      'POST /api/auth/otp/request': () => ({ body: { phone: '+919876543210', expiresInSeconds: 300 } }),
      'POST /api/auth/otp/verify': () => ({ body: { token: 'jwt-4', user: { ...testUser, name: null, onboarded: false } } }),
    })
    renderLogin('/providers/abc?action=call')
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    await user.type(await screen.findByLabelText('6-digit code'), '222222')
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        `/onboarding?returnTo=${encodeURIComponent('/providers/abc?action=call')}`,
      ),
    )
    expect(localStorage.getItem(TOKEN_KEY)).toBe('jwt-4')
  })
})
