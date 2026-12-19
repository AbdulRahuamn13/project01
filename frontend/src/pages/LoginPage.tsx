import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError, errorMessage } from '../api'
import { useAuth } from '../auth/context'
import { looksLikePhone, normalizePhoneInput, safeReturnTo } from '../lib'

type Step = 'phone' | 'code' | 'name'

export function LoginPage() {
  const [params] = useSearchParams()
  const returnTo = safeReturnTo(params.get('returnTo'))
  const navigate = useNavigate()
  const { token, user, signIn, updateUser } = useAuth()

  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const codeRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (step === 'code') codeRef.current?.focus()
    if (step === 'name') nameRef.current?.focus()
  }, [step])

  // Already signed in (and not in the middle of the optional name step)? Go back,
  // or first answer "What brings you here?" if this is the first login.
  if (token && step !== 'name') {
    const target = user?.onboarded === false ? `/onboarding?returnTo=${encodeURIComponent(returnTo)}` : returnTo
    return <Navigate to={target} replace />
  }

  async function requestCode(e?: FormEvent) {
    e?.preventDefault()
    const value = normalizePhoneInput(phone)
    if (!looksLikePhone(value)) {
      setError('Enter a 10-digit mobile number, or a full number starting with +.')
      return
    }
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      const res = await api.requestOtp(value)
      setSentTo(res.phone)
      setDevCode(res.devCode ?? null)
      setCode('')
      setStep('code')
      setInfo(`We sent a 6-digit code to ${res.phone}.`)
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError('Too many codes were requested for this number. Please wait a while (up to an hour) and try again.')
      } else if (err instanceof ApiError && err.status === 400) {
        setError(Object.values(err.fieldErrors)[0] ?? 'That phone number does not look right.')
      } else {
        setError(errorMessage(err, 'Could not send the code.'))
      }
    } finally {
      setBusy(false)
    }
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      // Send the normalised number the server echoed back.
      const res = await api.verifyOtp(sentTo || normalizePhoneInput(phone), code)
      if (res.user.onboarded === false) {
        // First login: the redirect above sends them to "What brings you here?" (which also offers the name).
        signIn(res.token, res.user)
      } else if (!res.user.name) {
        setStep('name')
        setInfo(null)
        signIn(res.token, res.user)
      } else {
        signIn(res.token, res.user)
        navigate(returnTo, { replace: true })
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setError('That code is wrong or has expired. Check it and try again, or ask for a new code.')
      } else if (err instanceof ApiError && err.status === 429) {
        setError('Too many attempts. Please ask for a new code.')
      } else {
        setError(errorMessage(err, 'Could not verify the code.'))
      }
    } finally {
      setBusy(false)
    }
  }

  async function saveName(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      navigate(returnTo, { replace: true })
      return
    }
    setBusy(true)
    setError(null)
    try {
      const user = await api.updateMe({ name: trimmed })
      updateUser(user)
      navigate(returnTo, { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setError(err.fieldErrors.name ?? 'Please check your name and try again.')
      } else {
        setError(errorMessage(err, 'Could not save your name.'))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page page--narrow login">
      <div className="card">
        {step === 'phone' && (
          <form onSubmit={requestCode} noValidate>
            <h1>Sign in</h1>
            <p className="muted">We'll text you a one-time code. No password needed.</p>
            <div className="field">
              <label htmlFor="login-phone">Mobile number</label>
              <input
                id="login-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
              <span className="hint">Indian 10-digit numbers get +91 added.</span>
            </div>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn--block" disabled={busy}>
              {busy ? 'Sending…' : 'Send code'}
            </button>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={verifyCode} noValidate>
            <h1>Enter code</h1>
            {info && (
              <p className="muted" role="status">
                {info}
              </p>
            )}
            {devCode && (
              <p className="dev-hint">
                Dev mode: your code is <strong>{devCode}</strong>
              </p>
            )}
            <div className="field">
              <label htmlFor="login-code">6-digit code</label>
              <input
                id="login-code"
                ref={codeRef}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                className="code-input"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
            </div>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn--block" disabled={busy}>
              {busy ? 'Checking…' : 'Verify and sign in'}
            </button>
            <div className="login__links">
              <button
                type="button"
                className="btn btn--link"
                onClick={() => {
                  setStep('phone')
                  setError(null)
                  setInfo(null)
                  setDevCode(null)
                }}
              >
                Change number
              </button>
              <button type="button" className="btn btn--link" onClick={() => requestCode()} disabled={busy}>
                Send a new code
              </button>
            </div>
          </form>
        )}

        {step === 'name' && (
          <form onSubmit={saveName} noValidate>
            <h1>You're signed in</h1>
            <p className="muted">Add your name so providers and other users know who wrote a review. You can skip this.</p>
            <div className="field">
              <label htmlFor="login-name">Your name (optional)</label>
              <input
                id="login-name"
                ref={nameRef}
                type="text"
                autoComplete="name"
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn--block" disabled={busy}>
              {busy ? 'Saving…' : 'Save and continue'}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--block"
              onClick={() => navigate(returnTo, { replace: true })}
              disabled={busy}
            >
              Skip for now
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
