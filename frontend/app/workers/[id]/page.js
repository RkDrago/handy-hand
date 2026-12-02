'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { api } from '../../../lib/api'
import { availabilityLabel, formatRate } from '../../../lib/format'
import { useSession } from '../../../lib/useSession'

export default function WorkerPage() {
  const params = useParams()
  const router = useRouter()
  const workerId = params?.id
  const { user, loading: sessionLoading } = useSession()

  const [state, setState] = useState({ status: 'loading', worker: null, isMe: false, conversationId: null })
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(null)

  useEffect(() => {
    if (!workerId) return
    let cancelled = false
    api(`/api/workers/${workerId}`)
      .then((data) => {
        if (cancelled) return
        setState({
          status: 'ready',
          worker: data.worker,
          isMe: Boolean(data.isMe),
          conversationId: data.conversationId ?? null,
        })
        if (data.worker) {
          setMessage(
            (current) =>
              current ||
              `Hi ${data.worker.displayName}, I need help with ${data.worker.categoryLabel.toLowerCase()}. Are you available?`,
          )
        }
      })
      .catch((error) => {
        if (!cancelled) setState({ status: 'error', worker: null, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [workerId])

  async function startChat(event) {
    event.preventDefault()
    setSending(true)
    setSendError(null)
    try {
      const { conversation } = await api('/api/conversations', {
        method: 'POST',
        body: { workerId, message: message.trim() || undefined, subject: state.worker?.categoryLabel },
      })
      router.push(`/chats/${conversation.id}`)
    } catch (error) {
      setSendError(error.message)
      setSending(false)
    }
  }

  if (state.status === 'loading') {
    return (
      <div className="stack">
        <div className="skeleton" style={{ height: 190 }} />
        <div className="skeleton" style={{ height: 140 }} />
      </div>
    )
  }

  if (state.status === 'error' || !state.worker) {
    return (
      <div className="empty">
        <span className="big" aria-hidden="true">
          🧐
        </span>
        <h3>Worker not found</h3>
        <p className="muted">{state.error ?? 'This listing may have been removed.'}</p>
        <Link className="btn" href="/">
          Back to search
        </Link>
      </div>
    )
  }

  const worker = state.worker
  const place = [worker.city, worker.location ? 'has a map location' : null].filter(Boolean).join(' · ')

  return (
    <div className="stack">
      <Link href="/" className="faint">
        ← Back to search
      </Link>

      <section className="card">
        <div className="detail-head">
          <span className="avatar-lg" aria-hidden="true">
            {worker.categoryIcon}
          </span>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="row" style={{ gap: 9 }}>
              <h1 className="page-title" style={{ margin: 0 }}>
                {worker.displayName}
              </h1>
              <span className={`badge ${worker.availability}`}>
                {availabilityLabel(worker.availability)}
              </span>
            </div>
            <p className="muted" style={{ margin: '4px 0 0' }}>
              <strong>{worker.categoryLabel}</strong>
              {worker.headline ? ` — ${worker.headline}` : ''}
            </p>
            {place ? <p className="faint" style={{ margin: '4px 0 0' }}>📍 {place}</p> : null}
          </div>
          {state.isMe ? (
            <Link className="btn ghost" href="/become-a-worker">
              Edit my listing
            </Link>
          ) : null}
        </div>

        <dl className="fact-list" style={{ marginTop: 18 }}>
          <div className="fact">
            <dt>Rate</dt>
            <dd>{formatRate(worker.hourlyRate, worker.currency)}</dd>
          </div>
          <div className="fact">
            <dt>Trade</dt>
            <dd>{worker.categoryLabel}</dd>
          </div>
          <div className="fact">
            <dt>Area</dt>
            <dd>{worker.city || 'Not specified'}</dd>
          </div>
          <div className="fact">
            <dt>Listed</dt>
            <dd>{new Date(worker.createdAt).toLocaleDateString()}</dd>
          </div>
        </dl>

        {worker.bio ? (
          <>
            <h2 className="section-title" style={{ marginTop: 20 }}>
              About
            </h2>
            <p className="muted" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
              {worker.bio}
            </p>
          </>
        ) : null}
      </section>

      {state.isMe ? (
        <div className="notice info">
          This is your own listing.{' '}
          {worker.verified
            ? 'Customers can find and message you from here.'
            : 'It is hidden from customers until an administrator approves it — edit your listing to resubmit for review.'}
        </div>
      ) : state.conversationId ? (
        <section className="card">
          <h2 className="section-title">You already have a chat with {worker.displayName}</h2>
          <p className="muted">Pick up the conversation, send photos of the problem, and agree on a time.</p>
          <Link className="btn" href={`/chats/${state.conversationId}`}>
            Open chat
          </Link>
        </section>
      ) : sessionLoading ? (
        <div className="skeleton" style={{ height: 150 }} />
      ) : !user ? (
        <section className="card">
          <h2 className="section-title">Sign in to message {worker.displayName}</h2>
          <p className="muted">
            Chats happen here on HandyHands — you can send photos of the problem and keep the whole
            conversation in one place.
          </p>
          <div className="row">
            <Link className="btn" href="/login">
              Sign in
            </Link>
            <Link className="btn ghost" href="/signup">
              Create an account
            </Link>
          </div>
        </section>
      ) : (
        <section className="card">
          <h2 className="section-title">Send a message to {worker.displayName}</h2>
          <form onSubmit={startChat}>
            <div className="field">
              <label htmlFor="first-message">Describe what you need</label>
              <textarea
                id="first-message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={4000}
                placeholder="What needs fixing, and when would suit you?"
              />
              <span className="hint">
                You can attach photos of the problem in the chat. {4000 - message.length} characters left.
              </span>
            </div>
            {sendError ? <div className="notice error" style={{ marginBottom: 12 }}>{sendError}</div> : null}
            <button className="btn" type="submit" disabled={sending}>
              {sending ? 'Opening chat…' : 'Start chat'}
            </button>
          </form>
        </section>
      )}
    </div>
  )
}
