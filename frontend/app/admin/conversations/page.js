'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

import RequireAdmin from '../../../components/admin/RequireAdmin'
import { api } from '../../../lib/api'
import { initials, relativeTime } from '../../../lib/format'

export default function ConversationsPage() {
  return (
    <RequireAdmin>
      <Conversations />
    </RequireAdmin>
  )
}

function Conversations() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      setData(await api('/api/admin/conversations'))
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(load, 20000)
    return () => clearInterval(timer)
  }, [load])

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Chat monitor</h1>
          <p>Every customer ↔ worker conversation on the platform, newest activity first.</p>
        </div>
        <div className="head-actions">
          <button className="btn ghost sm" type="button" onClick={load}>
            ⟳ Refresh
          </button>
        </div>
      </div>

      {error ? <div className="notice error">{error}</div> : null}
      {!data ? (
        <div className="loading">Loading conversations…</div>
      ) : data.conversations.length === 0 ? (
        <div className="empty">
          <span className="big" aria-hidden="true">
            💬
          </span>
          <h3>No conversations yet</h3>
          <p className="muted">Chats appear here as soon as a customer messages a worker.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Worker</th>
                <th>Subject</th>
                <th>Messages</th>
                <th>Last activity</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.conversations.map((conversation) => (
                <tr key={conversation.id}>
                  <td>
                    <div className="identity">
                      <span className="avatar" aria-hidden="true">
                        {initials(conversation.customer?.name)}
                      </span>
                      <div>
                        <div className="name">{conversation.customer?.name ?? '—'}</div>
                        <div className="sub mono">{conversation.customer?.email ?? '—'}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="name">{conversation.worker?.name ?? '—'}</div>
                    <div className="sub">{conversation.worker?.categoryLabel ?? '—'}</div>
                  </td>
                  <td>{conversation.subject ?? <span className="faint">—</span>}</td>
                  <td>{conversation.messageCount}</td>
                  <td className="faint">{relativeTime(conversation.lastMessageAt)}</td>
                  <td>
                    <div className="cell-actions">
                      <Link className="btn ghost sm" href={`/admin/conversations/${conversation.id}`}>
                        Read
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
