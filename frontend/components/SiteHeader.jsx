'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { initials } from '../lib/format'
import { signOut, useSession } from '../lib/useSession'

/** The admin console is part of this app. */
const ADMIN_URL = '/admin'

export default function SiteHeader() {
  const { user, loading, refresh } = useSession()
  const pathname = usePathname() ?? '/'
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  const isActive = (href) => (href === '/' ? pathname === '/' : pathname.startsWith(href))

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
    } catch {
      // Even if the call fails, drop the local view.
    }
    await refresh()
    setSigningOut(false)
    router.push('/')
    router.refresh()
  }

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            🛠
          </span>
          <span className="brand-text">HandyHands</span>
        </Link>

        <button
          type="button"
          className="nav-toggle"
          aria-expanded={menuOpen}
          aria-label="Toggle navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? '✕' : '☰'}
        </button>

        <nav className={`nav ${menuOpen ? 'open' : ''}`}>
          <Link href="/" className={isActive('/') ? 'active' : ''}>
            Find workers
          </Link>
          <Link href="/chats" className={isActive('/chats') ? 'active' : ''}>
            Chats
          </Link>
          <Link href="/become-a-worker" className={isActive('/become-a-worker') ? 'active' : ''}>
            Offer services
          </Link>

          {user?.role === 'admin' ? (
            <Link href={ADMIN_URL} className="nav-admin">
              Admin dashboard
            </Link>
          ) : null}

          {loading ? null : user ? (
            <>
              <span className="user-chip" title={user.email ?? user.name}>
                {user.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.picture} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <span className="user-chip-initials" aria-hidden="true">
                    {initials(user.name)}
                  </span>
                )}
                <span className="user-chip-name">{user.name || 'Signed in'}</span>
                <span className="badge role">{user.role}</span>
              </span>
              <button className="btn ghost sm" type="button" onClick={handleSignOut} disabled={signingOut}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn ghost sm">
                Sign in
              </Link>
              <Link href="/signup" className="btn sm">
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
