'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { api } from '../../lib/api'
import { useQueryParams } from '../../lib/useQueryParam'
import { useSession } from '../../lib/useSession'

export default function VerifyPage() {
  const router = useRouter()
  const params = useQueryParams()
  const { refresh } = useSession()

  const email = params.get('email') ?? ''
  const returnTo = params.get('returnTo') || '/'
  const deliveredByConsole = params.get('sent') === 'console'

  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState('')
  const [note, setNote] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const prefilled = useRef(false)

  // Query params are only readable after mount, so prefill the development code
  // then — once, and never over something the visitor has typed.
  useEffect(() => {
    const dev = params.get('dev')
    if (dev && !prefilled.current) {
      prefilled.current = true
      setDevCode(dev)
      setCode(dev)
    }
  }, [params])

  useEffect(() => {
    if (deliveredByConsole) {
      setNote('Email is not configured on the server, so your code was printed in the API logs.')
    }
  }, [deliveredByConsole])

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('/api/auth/verify-otp', { method: 'POST', body: { email, code } })
      await refresh()
      router.push(returnTo)
      router.refresh()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  async function resend() {
    setResending(true)
    setError(null)
    try {
      const data = await api('/api/auth/resend-otp', { method: 'POST', body: { email } })
      setNote(data.message)
      if (data.devCode) {
        setDevCode(data.devCode)
        setCode(data.devCode)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setResending(false)
    }
  }

  if (!email) {
    return (
      <div className="empty">
        <span className="big" aria-hidden="true">
          ✉️
        </span>
        <h3>Nothing to verify</h3>
        <p className="muted">Start by creating an account.</p>
        <Link className="btn" href="/signup">
          Create an account
        </Link>
      </div>
    )
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1 className="page-title">Verify your email</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          Enter the 6-digit code we sent to <strong>{email}</strong>.
        </p>

        {note ? <div className="notice info">{note}</div> : null}
        {devCode ? (
          <div className="notice success">
            Development code: <strong style={{ letterSpacing: 3 }}>{devCode}</strong>
          </div>
        ) : null}
        {error ? <div className="notice error">{error}</div> : null}

        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="code">Verification code</label>
            <input
              id="code"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              className="otp-input"
              required
              placeholder="123456"
            />
          </div>

          <button className="btn block" type="submit" disabled={busy || code.length !== 6}>
            {busy ? 'Verifying…' : 'Verify & continue'}
          </button>
        </form>

        <div className="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
          <button className="btn ghost sm" type="button" onClick={resend} disabled={resending}>
            {resending ? 'Sending…' : 'Resend code'}
          </button>
          <Link className="faint" href="/signup">
            Use a different email
          </Link>
        </div>
      </div>
    </div>
  )
}
