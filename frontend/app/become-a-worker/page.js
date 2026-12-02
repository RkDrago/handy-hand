'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import { api } from '../../lib/api'
import { useMe } from '../../lib/useSession'

const AVAILABILITY = [
  { value: 'available', label: 'Available — taking new jobs' },
  { value: 'busy', label: 'Busy — limited availability' },
  { value: 'away', label: 'Away — not taking jobs right now' },
]

const BLANK = {
  displayName: '',
  category: '',
  headline: '',
  city: '',
  phone: '',
  hourlyRate: '',
  availability: 'available',
  bio: '',
  lat: null,
  lng: null,
}

export default function BecomeAWorkerPage() {
  const { user, profile, loading, error, refresh } = useMe()
  const [categories, setCategories] = useState([])
  const [form, setForm] = useState(BLANK)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)
  const [formError, setFormError] = useState(null)
  const [geo, setGeo] = useState({ status: 'idle', message: '' })

  useEffect(() => {
    let cancelled = false
    api('/api/categories')
      .then((data) => !cancelled && setCategories(data.categories ?? []))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Prefill from the existing profile (or the account name for a new one).
  useEffect(() => {
    if (profile) {
      setForm({
        displayName: profile.displayName ?? '',
        category: profile.category ?? '',
        headline: profile.headline ?? '',
        city: profile.city ?? '',
        phone: profile.phone ?? '',
        hourlyRate: profile.hourlyRate ?? '',
        availability: profile.availability ?? 'available',
        bio: profile.bio ?? '',
        lat: profile.location?.lat ?? null,
        lng: profile.location?.lng ?? null,
      })
    } else if (user && !form.displayName) {
      setForm((f) => ({ ...f, displayName: user.name ?? '' }))
    }
  }, [profile, user]) // eslint-disable-line react-hooks/exhaustive-deps

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  function pinLocation() {
    if (!navigator.geolocation) {
      setGeo({ status: 'error', message: 'This browser cannot share your location.' })
      return
    }
    setGeo({ status: 'locating', message: 'Getting your location…' })
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setForm((f) => ({
          ...f,
          lat: Number(position.coords.latitude.toFixed(5)),
          lng: Number(position.coords.longitude.toFixed(5)),
        }))
        setGeo({ status: 'ready', message: 'Pinned. This is only used to sort you in nearby searches.' })
      },
      () =>
        setGeo({
          status: 'error',
          message: 'Could not read your location. You can type your city instead — just note you will not appear in nearby searches.',
        }),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setFormError(null)
    setNotice(null)
    try {
      const { profile: saved } = await api('/api/me/worker', {
        method: 'PUT',
        body: {
          displayName: form.displayName,
          category: form.category,
          headline: form.headline || null,
          city: form.city || null,
          phone: form.phone || null,
          hourlyRate: form.hourlyRate === '' ? null : Number(form.hourlyRate),
          availability: form.availability,
          bio: form.bio || null,
          lat: form.lat,
          lng: form.lng,
        },
      })
      await refresh()
      setNotice({
        tone: 'success',
        text:
          saved.verificationStatus === 'verified'
            ? `Saved. You are listed under ${saved.categoryLabel} — customers can find and message you.`
            : `Saved under ${saved.categoryLabel}. An administrator will review your listing before it appears to customers.`,
      })
    } catch (error) {
      setFormError(error.message)
    } finally {
      setSaving(false)
    }
  }

  async function removeListing() {
    if (!window.confirm('Remove your listing? Customers will no longer find you, but your chats stay.')) return
    try {
      await api('/api/me/worker', { method: 'DELETE' })
      await refresh()
      setNotice({ tone: 'info', text: 'Your listing is hidden. Fill the form and save to list yourself again.' })
    } catch (error) {
      setFormError(error.message)
    }
  }

  if (loading) {
    return (
      <div className="stack">
        <div className="skeleton" style={{ height: 120 }} />
        <div className="skeleton" style={{ height: 320 }} />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="empty">
        <span className="big" aria-hidden="true">
          🧰
        </span>
        <h3>Sign in to offer your services</h3>
        <p className="muted">
          Creating a listing takes a minute. Customers can then see your trade, area and rate, and
          message you directly.
        </p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link className="btn" href="/signup?role=worker">
            Create a worker account
          </Link>
          <Link className="btn ghost" href="/login">
            Sign in
          </Link>
        </div>
        {error ? <p className="faint">{error}</p> : null}
      </div>
    )
  }

  return (
    <div className="stack">
      <div>
        <h1 className="page-title">{profile ? 'Your worker listing' : 'Offer your services'}</h1>
        <p className="muted">
          Tell customers what you do and where you work. Your number is only shared with customers you
          are already chatting with — never published on your public listing.
        </p>
      </div>

      {notice ? <div className={`notice ${notice.tone}`}>{notice.text}</div> : null}
      {formError ? <div className="notice error">{formError}</div> : null}
      {profile?.verificationStatus === 'pending' ? (
        <div className="notice info">
          ⏳ Your listing is waiting for admin review. It stays hidden from customers until an
          administrator approves it.
        </div>
      ) : null}
      {profile?.verificationStatus === 'rejected' ? (
        <div className="notice error">
          Your listing was not approved{profile.verificationNote ? `: ${profile.verificationNote}` : '.'}{' '}
          Update it below and save to send it back for review.
        </div>
      ) : null}
      {profile?.verificationStatus === 'verified' ? (
        <div className="notice success">✅ Verified — customers can find and message you.</div>
      ) : null}
      {profile && !profile.isActive ? (
        <div className="notice info">
          Your listing is currently hidden. Save the form to put it back in search results.
        </div>
      ) : null}

      <form className="card" onSubmit={save}>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="displayName">Name shown to customers *</label>
            <input
              id="displayName"
              value={form.displayName}
              onChange={(event) => update('displayName', event.target.value)}
              maxLength={60}
              required
              placeholder="e.g. Ramesh Kumar"
            />
          </div>

          <div className="field">
            <label htmlFor="category">Trade / service *</label>
            <select
              id="category"
              value={form.category}
              onChange={(event) => update('category', event.target.value)}
              required
            >
              <option value="">Choose a category…</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.icon} {category.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="headline">One-line pitch</label>
          <input
            id="headline"
            value={form.headline}
            onChange={(event) => update('headline', event.target.value)}
            maxLength={120}
            placeholder="e.g. Split & window AC service, gas refill, 8 years experience"
          />
          <span className="hint">{120 - form.headline.length} characters left</span>
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor="city">City / area</label>
            <input
              id="city"
              value={form.city}
              onChange={(event) => update('city', event.target.value)}
              maxLength={80}
              placeholder="e.g. Indore, Vijay Nagar"
            />
          </div>

          <div className="field">
            <label htmlFor="phone">Phone (shared only with your customers)</label>
            <input
              id="phone"
              value={form.phone}
              onChange={(event) => update('phone', event.target.value)}
              maxLength={24}
              inputMode="tel"
              placeholder="e.g. +91 98xxx xxxxx"
            />
          </div>

          <div className="field">
            <label htmlFor="hourlyRate">Hourly rate (optional)</label>
            <input
              id="hourlyRate"
              value={form.hourlyRate}
              onChange={(event) => update('hourlyRate', event.target.value)}
              inputMode="decimal"
              placeholder="e.g. 450"
            />
            <span className="hint">Leave blank to show “Rate on request”.</span>
          </div>

          <div className="field">
            <label htmlFor="availability">Availability</label>
            <select
              id="availability"
              value={form.availability}
              onChange={(event) => update('availability', event.target.value)}
            >
              {AVAILABILITY.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label>Service area</label>
          <div className="row">
            <button type="button" className="btn ghost" onClick={pinLocation} disabled={geo.status === 'locating'}>
              📍 {form.lat != null ? 'Update my pinned location' : 'Pin my location'}
            </button>
            {form.lat != null ? (
              <>
                <span className="badge brand">
                  {form.lat}, {form.lng}
                </span>
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => {
                    update('lat', null)
                    update('lng', null)
                    setGeo({ status: 'idle', message: '' })
                  }}
                >
                  Remove
                </button>
              </>
            ) : null}
          </div>
          <span className="hint">
            {geo.message || 'Pinning your location lets customers find you in “nearby” searches. Only a rough distance is ever shown to them.'}
          </span>
        </div>

        <div className="field">
          <label htmlFor="bio">About your work</label>
          <textarea
            id="bio"
            value={form.bio}
            onChange={(event) => update('bio', event.target.value)}
            maxLength={1500}
            placeholder="What you fix, your experience, brands you work with, warranty you offer, working hours…"
          />
          <span className="hint">{1500 - form.bio.length} characters left</span>
        </div>

        <div className="row">
          <button className="btn" type="submit" disabled={saving}>
            {saving ? 'Saving…' : profile ? 'Save changes' : 'Publish my listing'}
          </button>
          {profile ? (
            <>
              <span className="spacer" />
              <button type="button" className="btn danger" onClick={removeListing}>
                Remove my listing
              </button>
            </>
          ) : null}
        </div>
      </form>

      {profile ? (
        <div className="notice">
          Customers see your listing at <Link href={`/workers/${profile.id}`}>/workers/{profile.id}</Link>.
        </div>
      ) : null}
    </div>
  )
}
