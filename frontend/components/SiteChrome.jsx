'use client'

import { usePathname } from 'next/navigation'

import SiteHeader from './SiteHeader'

/**
 * The public site chrome. The admin console at /admin renders its own
 * full-page shell, so those routes are left unwrapped.
 */
export default function SiteChrome({ children }) {
  const pathname = usePathname() ?? '/'
  if (pathname.startsWith('/admin')) return children

  return (
    <>
      <SiteHeader />
      <main className="container">{children}</main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <span>HandyHands — neighbourhood skills, at your fingertips.</span>
          <a href="/become-a-worker">Are you a worker? List your services →</a>
        </div>
      </footer>
    </>
  )
}
