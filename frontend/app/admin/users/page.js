'use client'

import { useCallback, useEffect, useState } from 'react'

import RequireAdmin from '../../../components/admin/RequireAdmin'
import { api } from '../../../lib/api'
import { dateTime, initials, statusBadgeClass } from '../../../lib/format'

const ROLES = [
  { value: '', label: 'All roles' },
  { value: 'customer', label: 'Customers' },
  { value: 'worker', label: 'Workers' },
  { value: 'admin', label: 'Admins' },
]

export default function UsersPage() {
  return (
    <RequireAdmin>
      <Users />
    </RequireAdmin>
  )
}

function Users() {
  const [role, setRole] = useState('')
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const params = new URLSearchParams()
    if (role) params.set('role', role)
    if (query) params.set('q', query)
    try {
      setData(await api(`/api/admin/users?${params.toString()}`))
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }, [role, query])

  useEffect(() => {
    load()
  }, [load])

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Users</h1>
          <p>Everyone with an account, and whether their email has been confirmed.</p>
        </div>
        <div className="head-actions">
          <button className="btn ghost sm" type="button" onClick={load}>
            ⟳ Refresh
          </button>
        </div>
      </div>

      <div className="filters" style={{ marginBottom: 14 }}>
        <div>
          <label htmlFor="role">Role</label>
          <select id="role" value={role} onChange={(event) => setRole(event.target.value)}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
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
          <label htmlFor="q">Search name or email</label>
          <input id="q" value={q} onChange={(event) => setQ(event.target.value)} placeholder="e.g. gmail" />
        </form>
        <button className="btn" type="button" onClick={() => setQuery(q.trim())}>
          Search
        </button>
      </div>

      {error ? <div className="notice error">{error}</div> : null}
      {!data ? (
        <div className="loading">Loading users…</div>
      ) : data.users.length === 0 ? (
        <div className="empty">
          <span className="big" aria-hidden="true">
            👥
          </span>
          <h3>No users match</h3>
          <p className="muted">Adjust the filters above.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Person</th>
                <th>Role</th>
                <th>Email</th>
                <th>Worker listing</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((user) => (
                <tr key={user.sub}>
                  <td>
                    <div className="identity">
                      <span className="avatar" aria-hidden="true">
                        {initials(user.name)}
                      </span>
                      <div>
                        <div className="name">{user.name ?? '—'}</div>
                        <div className="sub mono">{user.sub.slice(0, 8)}…</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="badge role">{user.role}</span>
                  </td>
                  <td>
                    <div className="mono">{user.email ?? '—'}</div>
                    <span className={`badge ${user.emailVerified ? 'verified' : 'pending'}`}>
                      {user.emailVerified ? 'verified' : 'unverified'}
                    </span>
                  </td>
                  <td>
                    {user.worker ? (
                      <>
                        <div>{user.worker.categoryLabel}</div>
                        <span className={statusBadgeClass(user.worker.verificationStatus)}>
                          {user.worker.verificationStatus}
                        </span>
                      </>
                    ) : (
                      <span className="faint">—</span>
                    )}
                  </td>
                  <td className="faint">{dateTime(user.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data ? (
        <p className="faint" style={{ marginTop: 10 }}>
          Showing {data.users.length} of {data.total} account{data.total === 1 ? '' : 's'}.
        </p>
      ) : null}
    </>
  )
}
