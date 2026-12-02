'use client'

import { useEffect, useState } from 'react'

import WorkerCard from '../components/WorkerCard'
import { api } from '../lib/api'

const RADIUS_OPTIONS = [2, 5, 10, 25, 50, 100]

const EMPTY_FILTERS = { q: '', category: '', lat: null, lng: null, radius: 25 }

export default function SearchPage() {
  const [categories, setCategories] = useState([])
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [summary, setSummary] = useState({ total: 0, radiusKm: null, skippedWithoutLocation: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [geoState, setGeoState] = useState({ status: 'idle', message: '' })

  const hasLocation = filters.lat != null && filters.lng != null

  // Catalogue loads once; it renders before sign-in.
  useEffect(() => {
    let cancelled = false
    api('/api/categories')
      .then((data) => {
        if (!cancelled) setCategories(data.categories ?? [])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Search whenever the filters change (debounced, previous request aborted).
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      const params = new URLSearchParams()
      if (filters.q.trim()) params.set('q', filters.q.trim())
      if (filters.category) params.set('category', filters.category)
      if (hasLocation) {
        params.set('lat', String(filters.lat))
        params.set('lng', String(filters.lng))
        params.set('radius', String(filters.radius))
      }
      params.set('limit', '36')

      try {
        const data = await api(`/api/workers?${params.toString()}`, { signal: controller.signal })
        if (controller.signal.aborted) return
        setResults(data.workers ?? [])
        setSummary({
          total: data.total ?? 0,
          radiusKm: data.radiusKm ?? null,
          skippedWithoutLocation: data.skippedWithoutLocation ?? 0,
        })
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 220)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [filters, hasLocation])

  function useMyLocation() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoState({ status: 'error', message: 'This browser cannot share your location.' })
      return
    }
    setGeoState({ status: 'locating', message: 'Finding you…' })
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGeoState({ status: 'ready', message: 'Showing workers closest to you.' })
        setFilters((f) => ({
          ...f,
          lat: Number(position.coords.latitude.toFixed(5)),
          lng: Number(position.coords.longitude.toFixed(5)),
        }))
      },
      (geoError) => {
        setGeoState({
          status: 'error',
          message:
            geoError.code === 1
              ? 'Location permission was denied. You can still search by trade and city.'
              : 'Could not get your location. You can still search by trade and city.',
        })
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  }

  function clearLocation() {
    setGeoState({ status: 'idle', message: '' })
    setFilters((f) => ({ ...f, lat: null, lng: null }))
  }

  const activeCategory = categories.find((c) => c.id === filters.category)

  return (
    <div className="stack">
      <section className="hero">
        <h1>Find a trusted worker near you</h1>
        <p>
          AC and cooler repair, electricians, carpenters, laptop repair, plumbers, painters and
          everything in between. Search by trade or location, then chat and share photos right here.
        </p>

        <form
          className="search-bar"
          onSubmit={(event) => {
            event.preventDefault()
            setFilters((f) => ({ ...f, q: query }))
          }}
        >
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="What do you need fixed? e.g. “ceiling fan not working”"
            aria-label="Search services"
          />
          <button className="btn" type="submit" style={{ background: '#0f172a' }}>
            Search
          </button>
          {hasLocation ? (
            <button type="button" className="btn ghost" onClick={clearLocation}>
              ✕ Clear location
            </button>
          ) : (
            <button
              type="button"
              className="btn ghost"
              onClick={useMyLocation}
              disabled={geoState.status === 'locating'}
            >
              📍 Use my location
            </button>
          )}
        </form>

        {hasLocation ? (
          <div className="row" style={{ marginTop: 12 }}>
            <label htmlFor="radius" style={{ margin: 0, color: '#fff', fontWeight: 600 }}>
              Within
            </label>
            <select
              id="radius"
              value={filters.radius}
              onChange={(event) => setFilters((f) => ({ ...f, radius: Number(event.target.value) }))}
              style={{ width: 'auto', minWidth: 120 }}
            >
              {RADIUS_OPTIONS.map((km) => (
                <option key={km} value={km}>
                  {km} km
                </option>
              ))}
            </select>
            <span className="faint" style={{ color: 'rgba(255,255,255,0.9)' }}>
              {geoState.message}
            </span>
          </div>
        ) : geoState.status === 'error' ? (
          <p className="faint" style={{ color: 'rgba(255,255,255,0.92)', marginTop: 10 }}>
            {geoState.message}
          </p>
        ) : null}
      </section>

      <section className="card">
        <div className="row" style={{ marginBottom: 12 }}>
          <h2 className="section-title" style={{ margin: 0 }}>
            Browse by trade
          </h2>
          <span className="spacer" />
          {filters.category ? (
            <button
              className="btn ghost sm"
              onClick={() => setFilters((f) => ({ ...f, category: '' }))}
            >
              Clear “{activeCategory?.label ?? 'category'}”
            </button>
          ) : null}
        </div>
        <div className="category-grid">
          {categories.length === 0
            ? Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="skeleton" style={{ height: 42 }} />
              ))
            : categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className={`category-tile ${filters.category === category.id ? 'selected' : ''}`}
                  aria-pressed={filters.category === category.id}
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      category: f.category === category.id ? '' : category.id,
                    }))
                  }
                >
                  <span className="emoji" aria-hidden="true">
                    {category.icon}
                  </span>
                  {category.label}
                </button>
              ))}
        </div>
      </section>

      {error ? <div className="notice error">{error}</div> : null}

      <section>
        <div className="row" style={{ marginBottom: 12 }}>
          <h2 className="section-title" style={{ margin: 0 }}>
            {loading && results === null
              ? 'Looking for workers…'
              : `${summary.total} worker${summary.total === 1 ? '' : 's'} found`}
          </h2>
          {hasLocation && summary.radiusKm ? (
            <span className="badge brand">within {summary.radiusKm} km</span>
          ) : null}
          {summary.skippedWithoutLocation > 0 && hasLocation ? (
            <span className="faint">
              {summary.skippedWithoutLocation} worker(s) hidden — no map location on their profile
            </span>
          ) : null}
        </div>

        {loading && results === null ? (
          <div className="worker-grid">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="skeleton" />
            ))}
          </div>
        ) : results && results.length > 0 ? (
          <div className="worker-grid">
            {results.map((worker) => (
              <WorkerCard key={worker.id} worker={worker} />
            ))}
          </div>
        ) : (
          <div className="empty">
            <span className="big" aria-hidden="true">
              🔍
            </span>
            <h3>No workers matched yet</h3>
            <p className="muted">
              {hasLocation
                ? 'Try a wider radius, or clear the location filter to search everywhere.'
                : 'Try another keyword or pick a different trade.'}
            </p>
            <div className="row" style={{ justifyContent: 'center' }}>
              {hasLocation ? (
                <button className="btn ghost" onClick={clearLocation}>
                  Search everywhere
                </button>
              ) : null}
              <a className="btn" href="/become-a-worker">
                List yourself as a worker
              </a>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
