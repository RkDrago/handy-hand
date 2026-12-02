'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import { api } from '../../lib/api'
import { initials, timeAgo } from '../../lib/format'
import { useSession } from '../../lib/useSession'

export default function ChatsPage() {
  const { user, loading: sessionLoading } = useSession()
  const [conversations, setConversations] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!user) {
      setConversations([])
      return undefined
    }
    let cancelled = false
    const load = async () => {
      try {
        const data = await api('/api/conversations')
        if (!cancelled) {
          setConversations(data.conversations ?? [])
          setError(null)
        }
      } catch (err) {
        if (!cancelled) setError(err.message)
      }
    }
    load()
    const timer = setInterval(load, 10000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [user])

  if (sessionLoading) {
    return (
      <div className="stack">
        <div className="skeleton" style={{ height: 74 }} />
        <div className="skeleton" style={{ height: 74 }} />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="empty">
        <span className="big" aria-hidden="true">
          💬
        </span>
        <h3>Sign in to see your chats</h3>
        <p className="muted">
          Find a worker, send a message and share photos of the problem — everything stays here.
        </p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link className="btn" href="/login">
            Sign in
          </Link>
          <Link className="btn ghost" href="/signup">
            Create an account
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="stack">
      <div>
        <h1 className="page-title">Your chats</h1>
        <p className="muted">
          Conversations you started with workers, and every customer who messaged you.
        </p>
      </div>

      {error ? <div className="notice error">{error}</div> : null}

      {conversations === null ? (
        <div className="stack">
          <div className="skeleton" style={{ height: 74 }} />
          <div className="skeleton" style={{ height: 74 }} />
          <div className="skeleton" style={{ height: 74 }} />
        </div>
      ) : conversations.length === 0 ? (
        <div className="empty">
          <span className="big" aria-hidden="true">
            🗨️
          </span>
          <h3>No conversations yet</h3>
          <p className="muted">Search for the trade you need and start a chat with a worker.</p>
          <Link className="btn" href="/">
            Find a worker
          </Link>
        </div>
      ) : (
        <div className="conv-list">
          {conversations.map((conversation) => (
            <Link key={conversation.id} href={`/chats/${conversation.id}`} className="conv-item">
              {conversation.counterpart.picture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="avatar"
                  src={conversation.counterpart.picture}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="avatar" aria-hidden="true">
                  {initials(conversation.counterpart.name)}
                </span>
              )}

              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="row" style={{ gap: 8 }}>
                  <strong>{conversation.counterpart.name}</strong>
                  <span className="badge">
                    {conversation.role === 'worker' ? 'you are the worker' : 'you are the customer'}
                  </span>
                  <span className="spacer" />
                  <span className="faint">{timeAgo(conversation.lastMessageAt)}</span>
                </div>
                <div className="preview" style={{ marginTop: 2 }}>
                  {conversation.lastMessage
                    ? `${conversation.lastMessage.mine ? 'You: ' : ''}${
                        conversation.lastMessage.image ? '📷 Photo' : ''
                      }${conversation.lastMessage.image && conversation.lastMessage.body ? ' · ' : ''}${
                        conversation.lastMessage.body ?? ''
                      }`
                    : 'No messages yet — say hello.'}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
