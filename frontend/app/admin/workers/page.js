'use client'

import { useCallback, useEffect, useState } from 'react'

import RequireAdmin from '../../../components/admin/RequireAdmin'
import ReviewActions from '../../../components/admin/ReviewActions'
import { api } from '../../../lib/api'
import { dateTime, relativeTime, statusBadgeClass } from '../../../lib/format'

const FILTERS = [
  { value: 'pending', label: 'Pending' },
  { value: 'verified', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
]

export default function WorkersPage() {
  return (
    <RequireAdmin>
      <Workers />
    </RequireAdmin>
  )
}

function Workers() {
  const [status, setStatus] = useState('pending')
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const params = new URLSearchParams({ status })
    if (query) params.set('q', query)
    try {
      setData(await api(`/api/admin/workers?${params.toString()}`))
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }, [status, query])

  useEffect(() => {
    load()
  }, [load])

  function handleReviewed(updated) {
    // Drop the row when it no longer matches the active filter.
    if (status !== 'all' && updated.verificationStatus !== status) {
      setData((d) => ({
        ...d,
        total: Math.max(0, d.total - 1),
        workers: d.workers.filter((w) => w.id !== updated.id),
      }))
      return
    }
    setData((d) => ({
      ...d,
      workers: d.workers.map((w) => (w.id === updated.id ? { ...w, ...updated } : w)),
    }))
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Worker review</h1>
          <p>
            Workers can publish a listing right away, but it stays out of search until you verify
            it. Check the name, trade, city and phone number before approving.
          </p>
        </div>
        <div className="head-actions">
          <button className="btn ghost sm" type="button" onClick={load}>
            ⟳ Refresh
          </button>
        </div>
      </div>

      <div className="filters" style={{ marginBottom: 14 }}>
        <div>
          <label htmlFor="status">Status</label>
          <select id="status" value={status} onChange={(event) => setStatus(event.target.value)}>
            {FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <form
          className="grow"
          onSubmit={(event) => {
            event.preventDefault()
            setQuery(q.trim())
          }}
        >
          <label htmlFor="q">Search name, city or headline</label>
          <input
            id="q"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="e.g. Indore"
          />
        </form>
        <button
          className="btn"
          type="button"
          onClick={() => setQuery(q.trim())}
          style={{ paddingTop: 9, paddingBottom: 9 }}
        >
          Search
        </button>
      </div>

      {error ? <div className="notice error">{error}</div> : null}
      {!data ? (
        <div className="loading">Loading listings…</div>
      ) : data.workers.length === 0 ? (
        <div className="empty">
          <span className="big" aria-hidden="true">
            📭
          </span>
          <h3>No listings here</h3>
          <p className="muted">
            {status === 'pending'
              ? 'Nothing is waiting for review right now.'
              : 'Try another status or search term.'}
          </p>
        </div>
      ) : (
        <div className="stack">
          <p className="faint" style={{ margin: 0 }}>
            {data.workers.length} of {data.total} listing{data.total === 1 ? '' : 's'}
          </p>
          {data.workers.map((worker) => (
            <article key={worker.id} className="card">
              <div className="identity">
                <span className="avatar" aria-hidden="true">
                  {worker.categoryLabel?.slice(0, 1) ?? '🧰'}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="name">{worker.displayName}</div>
                  <div className="sub">
                    {worker.categoryLabel}
                    {worker.city ? ` · ${worker.city}` : ''}
                    {worker.hourlyRate != null ? ` · ₹${worker.hourlyRate}/hr` : ' · rate not set'}
                  </div>
                </div>
                <span className="spacer" />
                <span className={statusBadgeClass(worker.verificationStatus)}>
                  {worker.verificationStatus}
                </span>
                <span className={`badge ${worker.isActive ? 'verified' : 'rejected'}`}>
                  {worker.isActive ? 'listed' : 'hidden'}
                </span>
              </div>

              <div className="split" style={{ marginTop: 12, gap: 12 }}>
                <dl className="stack" style={{ gap: 6, margin: 0 }}>
                  <Fact label="Account" value={worker.owner?.email ?? worker.sub} />
                  <Fact
                    label="Email verified"
                    value={worker.owner?.emailVerified ? 'yes' : 'no'}
                  />
                  <Fact label="Phone" value={worker.phone ?? 'not provided'} />
                  <Fact label="Submitted" value={dateTime(worker.createdAt)} />
                </dl>

                <div>
                  <div className="faint" style={{ marginBottom: 4 }}>
                    Headline
                  </div>
                  <p style={{ margin: '0 0 10px' }}>{worker.headline || '—'}</p>
                  <div className="faint" style={{ marginBottom: 4 }}>
                    About
                  </div>
                  <p className="muted" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                    {worker.bio || '—'}
                  </p>
                </div>
              </div>

              {worker.verificationNote ? (
                <div className="notice info" style={{ marginTop: 12 }}>
                  <strong>Note sent to the worker:</strong> {worker.verificationNote}
                </div>
              ) : null}

              <div className="faint" style={{ marginTop: 8 }}>
                Last updated {relativeTime(worker.updatedAt)}
                {worker.reviewedAt ? ` · reviewed ${dateTime(worker.reviewedAt)}` : ''}
              </div>

              <div style={{ marginTop: 12 }}>
                <ReviewActions worker={worker} onReviewed={handleReviewed} />
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}

function Fact({ label, value }) {
  return (
    <div className="row" style={{ gap: 8 }}>
      <span className="faint" style={{ minWidth: 108 }}>
        {label}
      </span>
      <span className="mono">{value}</span>
    </div>
  )
}
