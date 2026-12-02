import crypto from 'node:crypto'

import { config } from './config.js'
import { collection } from './db/index.js'

/* ------------------------------------------------------------------ *
 * Passwords — scrypt with a per-user salt. No native build step.       *
 * ------------------------------------------------------------------ */

const SCRYPT_KEYLEN = 64

/** `scrypt$<salt>$<hash>` — self-describing so the format can change later. */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex')
  return `scrypt$${salt}$${hash}`
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false
  const [scheme, salt, hash] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !hash) return false
  const candidate = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN)
  const expected = Buffer.from(hash, 'hex')
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected)
}

/* ------------------------------------------------------------------ *
 * Sessions — an opaque random token in an httpOnly cookie, stored in   *
 * MongoDB. Revocation is a delete; expiry is a TTL index.             *
 * ------------------------------------------------------------------ */

export function readSessionToken(req) {
  const token = parseCookies(req.headers?.cookie)[config.sessionCookieName]
  return token || null
}

export async function createSession(userSub) {
  const token = crypto.randomBytes(32).toString('base64url')
  const now = new Date()
  await collection('sessions').insertOne({
    _id: token,
    userSub,
    createdAt: now,
    expiresAt: new Date(now.getTime() + config.sessionTtlMs),
  })
  return token
}

export async function destroySession(token) {
  if (token) await collection('sessions').deleteOne({ _id: token })
}

export function setSessionCookie(res, token) {
  res.append(
    'Set-Cookie',
    serializeCookie(config.sessionCookieName, token, { maxAgeMs: config.sessionTtlMs }),
  )
}

export function clearSessionCookie(res) {
  res.append('Set-Cookie', serializeCookie(config.sessionCookieName, '', { maxAgeMs: 0 }))
}

/* ------------------------------------------------------------------ *
 * Cookie helpers (no dependency on a cookie library)                   *
 * ------------------------------------------------------------------ */

export function parseCookies(header) {
  const out = {}
  if (!header) return out
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=')
    if (index === -1) continue
    const key = part.slice(0, index).trim()
    if (!key) continue
    try {
      out[key] = decodeURIComponent(part.slice(index + 1).trim())
    } catch {
      out[key] = part.slice(index + 1).trim()
    }
  }
  return out
}

export function serializeCookie(name, value, { maxAgeMs, secure = config.cookieSecure } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'SameSite=Lax', 'HttpOnly']
  if (maxAgeMs != null) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAgeMs / 1000))}`)
  if (secure) parts.push('Secure')
  return parts.join('; ')
}

/* ------------------------------------------------------------------ *
 * Express middleware                                                    *
 * ------------------------------------------------------------------ */

/**
 * Resolves the signed-in user from the session cookie on every request.
 * A missing, expired or orphaned session is simply "signed out".
 */
export function session() {
  return async (req, res, next) => {
    req.user = null
    try {
      const token = readSessionToken(req)
      if (token) {
        const stored = await collection('sessions').findOne({ _id: token })
        if (stored && stored.expiresAt > new Date()) {
          const user = await collection('users').findOne({ _id: stored.userSub })
          if (user) req.user = user
          else await collection('sessions').deleteOne({ _id: token })
        } else if (stored) {
          await collection('sessions').deleteOne({ _id: token })
        }
      }
    } catch (error) {
      console.warn('[handyhands] session lookup failed:', error?.message)
      req.user = null
    }
    next()
  }
}

export function requireUser(req, res, next) {
  if (!req.user) {
    res.status(401).json({ error: 'Sign in required' })
    return
  }
  if (!req.user.emailVerified) {
    res.status(403).json({ error: 'Verify your email to continue.', needsVerification: true })
    return
  }
  next()
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    res.status(401).json({ error: 'Sign in required' })
    return
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' })
    return
  }
  next()
}

const ALLOWED_ORIGINS = [config.appOrigin, config.adminOrigin, config.selfOrigin]

/**
 * CSRF guard for state-changing requests: the request must come from one of the
 * two web apps (or this API directly). Anyone else is rejected with 403.
 */
export function requireSameOrigin(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next()

  const origin = req.get('origin')
  if (!origin || origin === 'null') {
    // Same-origin form posts and non-browser clients omit Origin; the session
    // cookie is SameSite=Lax, which already blocks cross-site cookie sends.
    const referer = req.get('referer')
    if (!referer) return next()
    const refererOrigin = referer.replace(/^([^/]*\/\/[^/]+).*$/, '$1')
    if (ALLOWED_ORIGINS.includes(stripSlash(refererOrigin))) return next()
    res.status(403).json({ error: 'Cross-origin request rejected' })
    return
  }
  if (ALLOWED_ORIGINS.includes(stripSlash(origin))) return next()

  res.status(403).json({ error: 'Cross-origin request rejected' })
}

function stripSlash(value) {
  return String(value ?? '').replace(/\/+$/, '')
}
