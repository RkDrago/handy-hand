'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { api } from '../../lib/api'
import { useQueryParams } from '../../lib/useQueryParam'

export default function SignupPage() {
  const router = useRouter()
  const params = useQueryParams()

  const [role, setRole] = useState('customer')
  const [roleTouched, setRoleTouched] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  // Pre-select the account type from ?role=worker without overriding a choice.
  useEffect(() => {
    const requested = params.get('role')
    if (!roleTouched && (requested === 'worker' || requested === 'customer')) setRole(requested)
  }, [params, roleTouched])

  const update = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: { name: form.name, email: form.email, password: form.password, role },
      })
      const query = new URLSearchParams({ email: data.email, role })
      if (data.devCode) query.set('dev', data.devCode)
      if (!data.delivered) query.set('sent', 'console')
      router.push(`/verify?${query.toString()}`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1 className="page-title">Create your account</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          Join HandyHands to hire workers or offer your own services. We email a 6-digit code to
          confirm your address.
        </p>

        <div className="segmented" role="tablist" aria-label="Account type">
          {[
            { value: 'customer', label: 'I need a worker' },
            { value: 'worker', label: 'I am a worker' },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={role === option.value}
              className={role === option.value ? 'active' : ''}
              onClick={() => {
                setRole(option.value)
                setRoleTouched(true)
              }}
            >
              {option.label}
            </button>
          ))}
        </div>

        {error ? <div className="notice error">{error}</div> : null}

        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="name">Full name</label>
            <input
              id="name"
              value={form.name}
              onChange={update('name')}
              autoComplete="name"
              required
              minLength={2}
              placeholder="e.g. Priya Sharma"
            />
          </div>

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
              autoComplete="new-password"
              required
              minLength={8}
              placeholder="At least 8 characters"
            />
            <span className="hint">Use at least 8 characters.</span>
          </div>

          <button className="btn block" type="submit" disabled={busy}>
            {busy ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="muted" style={{ marginBottom: 0, marginTop: 16, textAlign: 'center' }}>
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
      </div>
    </div>
  )
}
