'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

import AdminShell from './AdminShell'
import { useAdmin } from '../../lib/useAdmin'

/**
 * Client-side gate: while the session is loading nothing is rendered, and a
 * signed-in non-admin is bounced to the login screen. The API independently
 * refuses admin data to anyone without the `admin` role.
 */
export default function RequireAdmin({ children }) {
  const router = useRouter()
  const { user, loading } = useAdmin()

  useEffect(() => {
    if (!loading && !(user && user.role === 'admin')) router.replace('/admin/login')
  }, [loading, user, router])

  if (loading) return <div className="loading">Checking your session…</div>
  if (!user || user.role !== 'admin') {
    return <div className="loading">Redirecting to sign in…</div>
  }

  return <AdminShell>{children}</AdminShell>
}
