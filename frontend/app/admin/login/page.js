'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { api } from '../../../lib/api'
import { useAdmin } from '../../../lib/useAdmin'

export default function AdminLoginPage() {
  const router = useRouter()
  const { user, loading, refresh } = useAdmin()

  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  // Already an admin? Go straight in.
  useEffect(() => {
    if (!loading && user?.role === 'admin') router.replace('/admin')
  }, [loading, user, router])

  const update = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: { email: form.email, password: form.password },
      })
      if (data.user?.role !== 'admin') {
        setError('That account does not have admin access.')
        setBusy(false)
        return
      }
      await refresh()
      router.push('/admin')
      router.refresh()
    } catch (err) {
      if (err.data?.needsVerification) {
        setError('Verify this account’s email on the customer site before signing in here.')
      } else {
        setError(err.message)
      }
      setBusy(false)
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="row" style={{ marginBottom: 12 }}>
          <span className="brand-mark" aria-hidden="true">
            🛠
          </span>
          <div>
            <strong>HandyHands</strong>
            <div className="faint" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Admin console
            </div>
          </div>
        </div>

        <h1>Administrator sign in</h1>
        <p className="muted">Review worker listings and monitor the platform.</p>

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
              placeholder="admin@handyhands.local"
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

        <div className="hint-box">
          Seeded administrator: <code>admin@handyhands.local</code> / <code>admin12345</code>
          <br />
          Create or change it with <code>npm run db:seed</code> in demo mode (see README).
        </div>
      </div>
    </div>
  )
}
