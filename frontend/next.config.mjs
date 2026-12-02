// The browser only ever talks to this Next.js origin. `/api/*` is proxied to
// the Express API, which keeps the session cookie first-party (no CORS, no
// SameSite=None) in every environment.
const apiUrl = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '')

/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }]
  },
}

export default nextConfig
