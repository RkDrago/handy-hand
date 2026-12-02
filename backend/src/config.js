import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const backendRoot = path.resolve(here, '..')

const bool = (v) => String(v ?? '').toLowerCase() === 'true'

const stripSlash = (value) => String(value ?? '').replace(/\/+$/, '')

const appOrigin = stripSlash(process.env.APP_ORIGIN ?? 'http://localhost:3000')
/**
 * The admin console is served by the same Next.js app at `/admin`, so its origin
 * is the site origin. Set ADMIN_ORIGIN only if you host the console separately.
 */
const adminOrigin = stripSlash(process.env.ADMIN_ORIGIN ?? appOrigin)

// A non-positive PORT means "any free port", which is never what a dev server
// wants here, so fall back to the documented default.
const requestedPort = Number(process.env.PORT)
const port = Number.isFinite(requestedPort) && requestedPort > 0 ? requestedPort : 4000

/**
 * The one switch for the whole dataset:
 *
 *   APP_ENV=demo        demo accounts, a separate demo database, signup codes
 *                       returned in API responses (no email provider needed)
 *   APP_ENV=production  the real database, no seeding, codes only by email
 *
 * Unset: `production` when NODE_ENV=production, otherwise `demo`.
 */
const appEnv = (() => {
  const raw = String(process.env.APP_ENV ?? '').trim().toLowerCase()
  if (!raw) return process.env.NODE_ENV === 'production' ? 'production' : 'demo'
  return ['production', 'prod', 'live'].includes(raw) ? 'production' : 'demo'
})()
const isDemo = appEnv === 'demo'
const isProduction = !isDemo

/** A local http origin — the only place demo data may be seeded by default. */
const isLocalOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(appOrigin)
const allowDemoSeed = bool(process.env.ALLOW_DEMO_SEED)

const resendApiKey = process.env.RESEND_API_KEY ?? ''

export const config = {
  /** 'demo' or 'production' — see the block above. */
  appEnv,
  isDemo,
  isProduction,

  /** Canonical origin the browser uses. Never derived from the Host header. */
  appOrigin,
  adminOrigin,
  port,
  /** Local URL of this API, allowed in addition to APP_ORIGIN for same-origin checks. */
  selfOrigin: `http://localhost:${port}`,

  /**
   * MongoDB connection. A running server is required — see README. Demo mode
   * defaults to its own database so demo data can never land in real data.
   */
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017',
  mongoDb: process.env.MONGODB_DB ?? (isDemo ? 'handyhands_demo' : 'handyhands'),

  /**
   * Demo data. Seeded automatically on boot in demo mode (and by `db:seed`).
   * Only ever into a local origin unless ALLOW_DEMO_SEED=true, because the demo
   * accounts share a known password.
   */
  isLocalOrigin,
  canSeedDemoData: isLocalOrigin || allowDemoSeed,
  seedDemoData:
    (process.env.SEED_DEMO_DATA != null ? bool(process.env.SEED_DEMO_DATA) : isDemo) &&
    (isLocalOrigin || allowDemoSeed),

  /** Session cookies are opaque tokens stored in MongoDB. */
  sessionCookieName: process.env.SESSION_COOKIE_NAME ?? 'hh_session',
  sessionTtlMs: Number(process.env.SESSION_TTL_DAYS ?? 30) * 24 * 60 * 60 * 1000,

  /** Email OTP verification. */
  otpTtlMs: Number(process.env.OTP_TTL_MINUTES ?? 10) * 60 * 1000,
  otpMaxAttempts: Number(process.env.OTP_MAX_ATTEMPTS ?? 5),
  otpResendCooldownMs: Number(process.env.OTP_RESEND_COOLDOWN_SECONDS ?? 45) * 1000,

  /** Transactional email — Resend. Without a key the code is logged instead. */
  resendApiKey,
  mailFrom: process.env.MAIL_FROM || 'HandyHands <onboarding@resend.dev>',

  /**
   * Return the OTP in the API response so a developer can finish signup with no
   * email provider. Always on in demo mode; in production only when forced.
   */
  exposeOtp: bool(process.env.EXPOSE_OTP) || isDemo,

  /** Seeded admin account; only used by the demo seed. */
  adminEmail: (process.env.ADMIN_EMAIL ?? 'admin@handyhands.local').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? 'admin12345',

  /** Local secret used to sign nothing sensitive, only to salt OTP hashes. */
  appSecret: process.env.APP_SECRET ?? crypto.randomBytes(16).toString('hex'),

  /** Only ever true for http://localhost origins during development. */
  allowInsecureLocalhost: bool(process.env.ALLOW_INSECURE_LOCALHOST) || appOrigin.startsWith('http://'),

  /** Secure cookies need HTTPS: true for any https origin, false on local http. */
  cookieSecure: !appOrigin.startsWith('http://'),

  uploadsDir: process.env.UPLOADS_DIR
    ? path.resolve(backendRoot, process.env.UPLOADS_DIR)
    : path.join(backendRoot, 'data', 'uploads'),

  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES ?? 5 * 1024 * 1024),
  backendRoot,
}

export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]

export const IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}
