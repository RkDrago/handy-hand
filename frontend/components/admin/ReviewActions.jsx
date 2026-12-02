'use client'

import { useState } from 'react'

import { api } from '../../lib/api'

/**
 * Approve / reject controls for one worker listing, plus a reject note.
 * `onReviewed` receives the updated worker row so the caller can update state.
 */
export default function ReviewActions({ worker, onReviewed, compact = false }) {
  const [note, setNote] = useState('')
  const [showNote, setShowNote] = useState(false)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)

  async function review(decision) {
    setBusy(decision)
    setError(null)
    try {
      const data = await api(`/api/admin/workers/${worker.id}/review`, {
        method: 'POST',
        body: { decision, note: decision === 'rejected' ? note.trim() || undefined : undefined },
      })
      setShowNote(false)
      setNote('')
      onReviewed?.(data.worker)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="cell-actions">
        {worker.verificationStatus !== 'verified' ? (
          <button
            className="btn ok sm"
            type="button"
            disabled={busy !== null}
            onClick={() => review('verified')}
          >
            {busy === 'verified' ? 'Approving…' : '✓ Approve'}
          </button>
        ) : null}

        {worker.verificationStatus !== 'rejected' ? (
          <button
            className="btn danger sm"
            type="button"
            disabled={busy !== null}
            onClick={() => (compact ? review('rejected') : setShowNote((s) => !s))}
          >
            {busy === 'rejected' ? 'Rejecting…' : '✕ Reject'}
          </button>
        ) : null}

        {worker.verificationStatus !== 'pending' ? (
          <button
            className="btn ghost sm"
            type="button"
            disabled={busy !== null}
            onClick={() => review('pending')}
          >
            ↺ Re-open
          </button>
        ) : null}
      </div>

      {showNote ? (
        <div>
          <label htmlFor={`note-${worker.id}`}>Reason (shown to the worker)</label>
          <textarea
            id={`note-${worker.id}`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. Add a clearer photo of your ID and a working phone number."
          />
          <button
            className="btn danger sm"
            type="button"
            style={{ marginTop: 8 }}
            disabled={busy !== null}
            onClick={() => review('rejected')}
          >
            {busy === 'rejected' ? 'Rejecting…' : 'Confirm rejection'}
          </button>
        </div>
      ) : null}

      {error ? <div className="notice error" style={{ margin: 0 }}>{error}</div> : null}
    </div>
  )
}
