'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

import RequireAdmin from '../../components/admin/RequireAdmin'
import ReviewActions from '../../components/admin/ReviewActions'
import { api } from '../../lib/api'
import { dateTime, relativeTime, statusBadgeClass } from '../../lib/format'

export default function DashboardPage() {
  return (
    <RequireAdmin>
      <Dashboard />
    </RequireAdmin>
  )
}

function Dashboard() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      setStats(await api('/api/admin/stats'))
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    load()
    // Keep the counters reasonably fresh while the console is open.
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [load])

  function handleReviewed() {
    load()
  }

  if (error) return <div className="notice error">{error}</div>
  if (!stats) return <div className="loading">Loading dashboard…</div>

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p>Everything happening on HandyHands right now.</p>
        </div>
        <div className="head-actions">
          <button className="btn ghost sm" type="button" onClick={load}>
            ⟳ Refresh
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <Stat label="Pending review" value={stats.workers.pending} sub="Worker listings waiting" />
        <Stat label="Verified workers" value={stats.workers.verified} sub={`${stats.workers.total} listings in total`} />
        <Stat label="Rejected" value={stats.workers.rejected} sub="Needs the worker’s fix" />
        <Stat label="Users" value={stats.users.total} sub={`${stats.users.customers} customers · ${stats.users.workers} workers`} />
        <Stat label="Unverified emails" value={stats.users.unverified} sub="Signed up, code not confirmed" />
        <Stat label="Conversations" value={stats.chats.conversations} sub={`${stats.chats.messages} messages`} />
        <Stat label="Active sessions" value={stats.chats.activeSessions} sub="Live sign-ins" />
      </div>

      <div className="split">
        <section className="card">
          <div className="card-head">
            <h2>⏳ Waiting for verification</h2>
            <span className="spacer" />
            <Link className="faint" href="/admin/workers?status=pending">
              Open review queue →
            </Link>
          </div>

          {stats.pendingQueue.length === 0 ? (
            <div className="empty">
              <span className="big" aria-hidden="true">
                🎉
              </span>
              Nothing waiting — every listing has been reviewed.
            </div>
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              {stats.pendingQueue.map((worker) => (
                <article key={worker.id} className="card" style={{ padding: 14 }}>
                  <div className="identity">
                    <span className="avatar" aria-hidden="true">
                      {worker.categoryLabel?.slice(0, 1) ?? '🧰'}
                    </span>
                    <div>
                      <div className="name">{worker.displayName}</div>
                      <div className="sub">
                        {worker.categoryLabel}
                        {worker.city ? ` · ${worker.city}` : ''}
                        {worker.hourlyRate ? ` · ₹${worker.hourlyRate}/hr` : ''}
                      </div>
                      <div className="faint">Submitted {relativeTime(worker.createdAt)}</div>
                    </div>
                    <span className="spacer" />
                    <span className={statusBadgeClass(worker.verificationStatus)}>
                      {worker.verificationStatus}
                    </span>
                  </div>

                  <div style={{ marginTop: 10 }}>
                    <ReviewActions worker={worker} onReviewed={handleReviewed} />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>💬 Recent conversations</h2>
            <span className="spacer" />
            <Link className="faint" href="/admin/conversations">
              See all →
            </Link>
          </div>

          {stats.recentConversations.length === 0 ? (
            <div className="empty">
              <span className="big" aria-hidden="true">
                💬
              </span>
              No chats yet.
            </div>
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              {stats.recentConversations.map((conversation) => (
                <Link
                  key={conversation.id}
                  href={`/admin/conversations/${conversation.id}`}
                  className="identity"
                  style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}
                >
                  <span className="avatar" aria-hidden="true">
                    {conversation.customer?.name?.slice(0, 1).toUpperCase() ?? '?'}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="name">
                      {conversation.customer?.name ?? 'Customer'} → {conversation.worker?.name ?? 'Worker'}
                    </div>
                    <div className="sub">
                      {conversation.worker?.categoryLabel ?? '—'} · {conversation.messageCount} message
                      {conversation.messageCount === 1 ? '' : 's'}
                    </div>
                    <div className="faint">Last activity {relativeTime(conversation.lastMessageAt)}</div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <p className="faint" style={{ marginTop: 18 }}>
        Counters refresh every 15 seconds · last checked {dateTime(new Date().toISOString())}
      </p>
    </>
  )
}

function Stat({ label, value, sub }) {
  return (
    <div className="stat">
      <span className="label">{label}</span>
      <div className="value">{value ?? 0}</div>
      {sub ? <div className="sub">{sub}</div> : null}
    </div>
  )
}
