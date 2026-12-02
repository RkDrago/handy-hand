'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'

import RequireAdmin from '../../../../components/admin/RequireAdmin'
import { api } from '../../../../lib/api'
import { dateTime } from '../../../../lib/format'

export default function ConversationDetailPage() {
  return (
    <RequireAdmin>
      <Transcript />
    </RequireAdmin>
  )
}

function Transcript() {
  const params = useParams()
  const id = params?.id

  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    if (!id) return
    try {
      setData(await api(`/api/admin/conversations/${id}`))
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  if (error) return <div className="notice error">{error}</div>
  if (!data) return <div className="loading">Loading transcript…</div>

  const { conversation, messages } = data

  return (
    <>
      <div className="page-head">
        <div>
          <Link className="faint" href="/admin/conversations">
            ← All conversations
          </Link>
          <h1 style={{ marginTop: 6 }}>
            {conversation.customer?.name ?? 'Customer'} ↔ {conversation.worker?.name ?? 'Worker'}
          </h1>
          <p>
            {conversation.worker?.categoryLabel ?? '—'} · started {dateTime(conversation.createdAt)} ·{' '}
            {messages.length} message{messages.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="head-actions">
          <button className="btn ghost sm" type="button" onClick={load}>
            ⟳ Refresh
          </button>
        </div>
      </div>

      <div className="split" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-head">
            <h2>Customer</h2>
          </div>
          <div className="identity">
            <span className="avatar" aria-hidden="true">
              {conversation.customer?.name?.slice(0, 1).toUpperCase() ?? '?'}
            </span>
            <div>
              <div className="name">{conversation.customer?.name ?? '—'}</div>
              <div className="sub mono">{conversation.customer?.email ?? '—'}</div>
              <div className="faint">
                Email {conversation.customer?.emailVerified ? 'verified' : 'not verified'}
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Worker</h2>
          </div>
          <div className="identity">
            <span className="avatar" aria-hidden="true">
              {conversation.worker?.name?.slice(0, 1).toUpperCase() ?? '?'}
            </span>
            <div>
              <div className="name">{conversation.worker?.name ?? '—'}</div>
              <div className="sub">{conversation.worker?.categoryLabel ?? '—'}</div>
              <div className="faint">Listing #{conversation.worker?.id?.slice(0, 8) ?? '—'}</div>
            </div>
          </div>
        </div>
      </div>

      {messages.length === 0 ? (
        <div className="empty">
          <span className="big" aria-hidden="true">
            📭
          </span>
          <h3>Empty conversation</h3>
          <p className="muted">The chat was opened but nothing has been said yet.</p>
        </div>
      ) : (
        <div className="thread">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`msg ${message.senderSub === conversation.customer?.sub ? 'customer' : 'worker'}`}
            >
              <div>
                <span className="who">{senderLabel(message, conversation)}</span>
                <span className="when">{dateTime(message.createdAt)}</span>
              </div>
              {message.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={message.image.url} alt="Attachment shared in this chat" />
              ) : null}
              {message.body ? <div style={{ whiteSpace: 'pre-wrap' }}>{message.body}</div> : null}
            </div>
          ))}
        </div>
      )}

      <p className="faint" style={{ marginTop: 12 }}>
        Transcripts are read-only. Messages are stored in MongoDB ({messages.length} loaded, newest
        500 shown).
      </p>
    </>
  )
}

function senderLabel(message, conversation) {
  // `mine` is always false for admin reads, so the sender is matched by sub.
  if (message.senderSub === conversation.customer?.sub) return conversation.customer?.name ?? 'Customer'
  if (message.senderSub === conversation.worker?.sub) return conversation.worker?.name ?? 'Worker'
  return 'Unknown sender'
}
