'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'

import { api, uploadImage } from '../../../lib/api'
import { clockTime, initials } from '../../../lib/format'

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
const POLL_MS = 4000

export default function ChatThreadPage() {
  const params = useParams()
  const conversationId = params?.id

  const [conversation, setConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState(null)

  const [draft, setDraft] = useState('')
  const [attachment, setAttachment] = useState(null)
  const [sending, setSending] = useState(false)
  const [lightbox, setLightbox] = useState(null)

  const lastCreatedAt = useRef(null)
  const bodyRef = useRef(null)
  const fileRef = useRef(null)

  // Initial load + polling for new messages.
  useEffect(() => {
    if (!conversationId) return undefined
    let cancelled = false

    async function load() {
      try {
        const [conversationData, messageData] = await Promise.all([
          api(`/api/conversations/${conversationId}`),
          api(`/api/conversations/${conversationId}/messages`),
        ])
        if (cancelled) return
        setConversation(conversationData.conversation)
        setMessages(messageData.messages ?? [])
        lastCreatedAt.current = messageData.messages?.at(-1)?.createdAt ?? null
        setStatus('ready')
        setError(null)
      } catch (err) {
        if (!cancelled) {
          setStatus('error')
          setError(err.message)
        }
      }
    }

    load()

    const timer = setInterval(async () => {
      try {
        const query = lastCreatedAt.current
          ? `?after=${encodeURIComponent(lastCreatedAt.current)}`
          : ''
        const { messages: fresh } = await api(
          `/api/conversations/${conversationId}/messages${query}`,
        )
        if (cancelled || !fresh || fresh.length === 0) return
        setMessages((previous) => {
          const seen = new Set(previous.map((m) => m.id))
          const merged = [...previous, ...fresh.filter((m) => !seen.has(m.id))]
          lastCreatedAt.current = merged.at(-1)?.createdAt ?? lastCreatedAt.current
          return merged
        })
      } catch {
        // Polling failures are silent; the next tick retries.
      }
    }, POLL_MS)

    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [conversationId])

  // Keep the newest message visible.
  useEffect(() => {
    const node = bodyRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages.length])

  const releaseAttachment = useCallback(() => {
    setAttachment((current) => {
      if (current?.previewUrl) URL.revokeObjectURL(current.previewUrl)
      return null
    })
  }, [])

  useEffect(() => releaseAttachment, [releaseAttachment])

  function pickFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Only images can be attached.')
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('That image is larger than 5 MB. Please pick a smaller one.')
      return
    }
    releaseAttachment()
    setAttachment({ file, previewUrl: URL.createObjectURL(file) })
    setError(null)
  }

  async function send(event) {
    event.preventDefault()
    const body = draft.trim()
    if (!body && !attachment) return

    setSending(true)
    setError(null)
    try {
      let imageKey
      if (attachment) {
        const image = await uploadImage(attachment.file)
        imageKey = image.key
      }
      const { message } = await api(`/api/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: { body: body || null, imageKey },
      })
      setMessages((previous) => [...previous, message])
      lastCreatedAt.current = message.createdAt
      setDraft('')
      releaseAttachment()
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  if (status === 'loading') {
    return <div className="skeleton" style={{ height: '60vh' }} />
  }

  if (status === 'error' || !conversation) {
    return (
      <div className="empty">
        <span className="big" aria-hidden="true">
          🚫
        </span>
        <h3>{error ?? 'Conversation not found'}</h3>
        <p className="muted">It may have been removed, or it does not belong to your account.</p>
        <Link className="btn" href="/chats">
          Back to chats
        </Link>
      </div>
    )
  }

  const counterpart = conversation.counterpart

  return (
    <div className="stack">
      <Link href="/chats" className="faint">
        ← All chats
      </Link>

      <div className="chat-window">
        <div className="chat-head">
          {counterpart.picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="avatar"
              src={counterpart.picture}
              alt=""
              referrerPolicy="no-referrer"
              style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover' }}
            />
          ) : (
            <span className="avatar" aria-hidden="true" style={{ width: 38, height: 38, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--brand-soft)', fontWeight: 700 }}>
              {initials(counterpart.name)}
            </span>
          )}
          <div style={{ minWidth: 0 }}>
            <strong>{counterpart.name}</strong>
            <div className="faint">
              {counterpart.kind === 'worker'
                ? conversation.worker?.categoryLabel ?? 'Worker'
                : 'Customer'}
            </div>
          </div>
          <span className="spacer" />
          {counterpart.workerId ? (
            <Link className="btn ghost sm" href={`/workers/${counterpart.workerId}`}>
              View listing
            </Link>
          ) : null}
          {conversation.workerPhone ? (
            <a className="btn sm" href={`tel:${conversation.workerPhone}`}>
              📞 {conversation.workerPhone}
            </a>
          ) : null}
        </div>

        <div className="chat-body" ref={bodyRef}>
          {messages.length === 0 ? (
            <div className="empty" style={{ margin: 'auto' }}>
              <span className="big" aria-hidden="true">
                👋
              </span>
              <h3>No messages yet</h3>
              <p className="muted">
                Describe the problem and attach a photo of what needs fixing or replacing.
              </p>
            </div>
          ) : (
            messages.map((message) => (
              <div key={message.id} className={`bubble-row ${message.mine ? 'mine' : ''}`}>
                <div className={`bubble ${message.mine ? 'mine' : ''}`}>
                  {message.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={message.image.url}
                      alt="Shared photo"
                      loading="lazy"
                      onClick={() => setLightbox(message.image.url)}
                    />
                  ) : null}
                  {message.body ? <span>{message.body}</span> : null}
                  <span className="meta">
                    {message.mine ? 'You' : counterpart.name} · {clockTime(message.createdAt)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {attachment ? (
          <div className="attach-preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={attachment.previewUrl} alt="Attachment preview" />
            <span style={{ flex: 1 }}>
              {attachment.file.name}{' '}
              <span className="faint">({Math.round(attachment.file.size / 1024)} KB)</span>
            </span>
            <button type="button" className="btn ghost sm" onClick={releaseAttachment}>
              Remove
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="notice error" style={{ margin: '0 13px 10px' }}>
            {error}
          </div>
        ) : null}

        <form className="chat-composer" onSubmit={send}>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            onChange={pickFile}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            className="btn ghost"
            onClick={() => fileRef.current?.click()}
            disabled={sending}
            aria-label="Attach a photo"
            title="Attach a photo"
          >
            📎
          </button>
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                send(event)
              }
            }}
            placeholder="Write a message… (Enter to send, Shift+Enter for a new line)"
            maxLength={4000}
            aria-label="Message"
          />
          <button className="btn" type="submit" disabled={sending || (!draft.trim() && !attachment)}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </form>
      </div>

      {lightbox ? (
        <div className="lightbox" role="presentation" onClick={() => setLightbox(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox} alt="Full size" />
        </div>
      ) : null}
    </div>
  )
}
