'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

import { initials } from '../../lib/format'
import { signOut, useAdmin } from '../../lib/useAdmin'

const LINKS = [
  { href: '/admin', label: 'Dashboard', icon: '📊' },
  { href: '/admin/workers', label: 'Worker review', icon: '✅' },
  { href: '/admin/users', label: 'Users', icon: '👥' },
  { href: '/admin/conversations', label: 'Chat monitor', icon: '💬' },
]

/** Sidebar + content frame shared by every signed-in admin screen. */
export default function AdminShell({ children }) {
  const pathname = usePathname() ?? '/admin'
  const router = useRouter()
  const { user, loading, refresh } = useAdmin()

  const isActive = (href) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href))

  async function handleSignOut() {
    try {
      await signOut()
    } catch {
      // A failed logout still drops the local view.
    }
    await refresh()
    router.push('/admin/login')
    router.refresh()
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link href="/admin" className="brand">
          <span className="brand-mark" aria-hidden="true">
            🛠
          </span>
          <span>
            HandyHands
            <span className="brand-sub">Admin console</span>
          </span>
        </Link>

        <nav className="side-nav">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className={isActive(link.href) ? 'active' : ''}>
              <span className="ico" aria-hidden="true">
                {link.icon}
              </span>
              {link.label}
            </Link>
          ))}
          <a href="/">
            <span className="ico" aria-hidden="true">
              ↗
            </span>
            Open site
          </a>
        </nav>

        <div className="side-foot">
          <div className="side-user">
            <strong>{loading ? 'Checking session…' : user?.name ?? 'Not signed in'}</strong>
            <span>{user?.email ?? ''}</span>
          </div>
          {user ? (
            <button className="btn ghost sm" type="button" onClick={handleSignOut}>
              Sign out
            </button>
          ) : null}
        </div>
      </aside>

      <main className="content">{children}</main>
    </div>
  )
}
