'use client'

import Link from 'next/link'

import { availabilityLabel, formatRate, formatDistance } from '../lib/format'

export default function WorkerCard({ worker }) {
  return (
    <article className="worker-card">
      <div className="row">
        <span className="avatar" aria-hidden="true">
          {worker.categoryIcon}
        </span>
        <div style={{ minWidth: 0 }}>
          <h3>{worker.displayName}</h3>
          <span className="faint">{worker.categoryLabel}</span>
        </div>
      </div>

      {worker.headline ? <p className="muted" style={{ margin: 0 }}>{worker.headline}</p> : null}

      <div className="row" style={{ gap: 8 }}>
        {worker.verified ? <span className="badge verified">✓ Verified</span> : null}
        <span className={`badge ${worker.availability}`}>{availabilityLabel(worker.availability)}</span>
        {worker.distanceKm != null ? (
          <span className="badge brand">📍 {formatDistance(worker.distanceKm)}</span>
        ) : null}
        {worker.city ? <span className="badge">{worker.city}</span> : null}
      </div>

      <div className="row">
        <strong>{formatRate(worker.hourlyRate, worker.currency)}</strong>
        <span className="spacer" />
        <Link className="btn sm" href={`/workers/${worker.id}`}>
          View &amp; message
        </Link>
      </div>
    </article>
  )
}
