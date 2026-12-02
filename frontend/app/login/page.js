'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { api } from '../../lib/api'
import { useSession } from '../../lib/useSession'

export default function LoginPage() {
  const router = useRouter()
  const { refresh } = useSession()

  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const update = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('/api/auth/login', {
        method: 'POST',
        body: { email: form.email, password: form.password },
      })
      await refresh()
      router.push('/')
      router.refresh()
    } catch (err) {
      // An unverified account is sent straight to the OTP step.
      if (err.status === 403 && err.data?.needsVerification) {
        const query = new URLSearchParams({ email: form.email })
        if (err.data.devCode) query.set('dev', err.data.devCode)
        router.push(`/verify?${query.toString()}`)
        return
      }
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1 className="page-title">Welcome back</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          Sign in to your HandyHands account.
        </p>

        {error ? <div className="notice error">{error}</div> : null}

        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              value={form.email}
              onChange={update('email')}
              autoComplete="email"
              required
              placeholder="you@example.com"
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={form.password}
              onChange={update('password')}
              autoComplete="current-password"
              required
              placeholder="Your password"
            />
          </div>

          <button className="btn block" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="muted" style={{ marginBottom: 0, marginTop: 16, textAlign: 'center' }}>
          New to HandyHands? <Link href="/signup">Create an account</Link>
        </p>
      </div>
    </div>
  )
}
