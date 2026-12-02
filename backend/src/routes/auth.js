import crypto from 'node:crypto'

import { Router } from 'express'

import {
  clearSessionCookie,
  createSession,
  destroySession,
  hashPassword,
  readSessionToken,
  requireSameOrigin,
  setSessionCookie,
  verifyPassword,
} from '../auth.js'
import { config } from '../config.js'
import { collection } from '../db/index.js'
import { asyncHandler, fail, requiredText, text } from '../http.js'
import { sendOtpEmail } from '../mailer.js'
import { publicUser } from '../serialize.js'

const router = Router()

// Every auth write is same-origin checked.
router.use(requireSameOrigin)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SELF_SERVICE_ROLES = new Set(['customer', 'worker'])
const MIN_PASSWORD_LENGTH = 8

function normalizeEmail(value) {
  const email = text(value, 160)?.toLowerCase()
  return email && EMAIL_RE.test(email) ? email : null
}

/** OTPs are stored hashed so a database leak cannot be replayed. */
function hashCode(email, code) {
  return crypto.createHash('sha256').update(`${config.appSecret}:${email}:${code}`).digest('hex')
}

function generateCode() {
  return String(crypto.randomInt(100000, 1000000))
}

/** Only included when a developer is running without an email provider. */
function otpDebug(code) {
  return config.exposeOtp ? { devCode: code } : {}
}

async function issueOtp(user) {
  const otps = collection('otps')
  const code = generateCode()
  const now = new Date()
  await otps.deleteMany({ email: user.email, purpose: 'signup' })
  await otps.insertOne({
    email: user.email,
    purpose: 'signup',
    codeHash: hashCode(user.email, code),
    attempts: 0,
    consumedAt: null,
    createdAt: now,
    expiresAt: new Date(now.getTime() + config.otpTtlMs),
  })
  const delivery = await sendOtpEmail({ to: user.email, code, name: user.name })
  return { code, delivery }
}

/** POST /api/auth/register — create (or refresh) an unverified account. */
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {}
    const email = normalizeEmail(body.email)
    if (!email) return fail(res, 400, 'Enter a valid email address.')

    const name = requiredText(body.name, { min: 2, max: 80 })
    if (!name) return fail(res, 400, 'Enter your name (at least 2 characters).')

    const password = typeof body.password === 'string' ? body.password : ''
    if (password.length < MIN_PASSWORD_LENGTH) {
      return fail(res, 400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
    }

    const role = SELF_SERVICE_ROLES.has(body.role) ? body.role : 'customer'
    const users = collection('users')
    const existing = await users.findOne({ email })

    if (existing?.emailVerified) {
      return fail(res, 409, 'That email is already registered. Try signing in instead.')
    }

    const now = new Date()
    const passwordHash = hashPassword(password)

    if (existing) {
      await users.updateOne(
        { _id: existing._id },
        { $set: { name, role, passwordHash, updatedAt: now } },
      )
    } else {
      await users.insertOne({
        _id: crypto.randomUUID(),
        email,
        name,
        role,
        passwordHash,
        emailVerified: false,
        picture: null,
        createdAt: now,
        updatedAt: now,
      })
    }

    const user = await users.findOne({ email })
    const { code, delivery } = await issueOtp(user)

    res.status(201).json({
      ok: true,
      email,
      role,
      needsVerification: true,
      delivered: delivery.delivered,
      emailChannel: delivery.channel,
      message: delivery.delivered
        ? 'We emailed you a 6-digit verification code.'
        : 'Email is not configured, so the verification code was printed in the API logs.',
      ...otpDebug(code),
    })
  }),
)

/** POST /api/auth/resend-otp — new code for an unverified account. */
router.post(
  '/resend-otp',
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email)
    if (!email) return fail(res, 400, 'Enter a valid email address.')

    const user = await collection('users').findOne({ email })
    if (!user) return fail(res, 404, 'No account found for that email.')
    if (user.emailVerified) return fail(res, 409, 'That email is already verified. Just sign in.')

    const pending = await collection('otps').findOne({ email, purpose: 'signup', consumedAt: null })
    if (pending && pending.createdAt && Date.now() - pending.createdAt.getTime() < config.otpResendCooldownMs) {
      const wait = Math.ceil(
        (config.otpResendCooldownMs - (Date.now() - pending.createdAt.getTime())) / 1000,
      )
      return fail(res, 429, `Please wait ${wait}s before requesting another code.`)
    }

    const { code, delivery } = await issueOtp(user)
    res.json({
      ok: true,
      email,
      delivered: delivery.delivered,
      emailChannel: delivery.channel,
      message: delivery.delivered
        ? 'We sent a new verification code.'
        : 'Email is not configured, so the verification code was printed in the API logs.',
      ...otpDebug(code),
    })
  }),
)

/** POST /api/auth/verify-otp — confirm the code, verify the account, sign in. */
router.post(
  '/verify-otp',
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email)
    const code = text(req.body?.code, 12)?.replace(/\s+/g, '')
    if (!email || !code) return fail(res, 400, 'Enter the code we emailed you.')

    const users = collection('users')
    const user = await users.findOne({ email })
    if (!user) return fail(res, 404, 'No account found for that email.')

    const otps = collection('otps')
    const otp = await otps.findOne({ email, purpose: 'signup', consumedAt: null })
    if (!otp) return fail(res, 400, 'That code has expired. Request a new one.')
    if (otp.expiresAt < new Date()) {
      await otps.deleteOne({ _id: otp._id })
      return fail(res, 400, 'That code has expired. Request a new one.')
    }
    if ((otp.attempts ?? 0) >= config.otpMaxAttempts) {
      return fail(res, 429, 'Too many incorrect attempts. Request a new code.')
    }
    if (otp.codeHash !== hashCode(email, code)) {
      await otps.updateOne({ _id: otp._id }, { $inc: { attempts: 1 } })
      return fail(res, 400, 'That code is not correct.')
    }

    await otps.updateOne({ _id: otp._id }, { $set: { consumedAt: new Date() } })
    if (!user.emailVerified) {
      await users.updateOne(
        { _id: user._id },
        { $set: { emailVerified: true, updatedAt: new Date() } },
      )
    }

    const token = await createSession(user._id)
    setSessionCookie(res, token)
    res.json({ ok: true, user: publicUser({ ...user, emailVerified: true }) })
  }),
)

/** POST /api/auth/login — email + password. */
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email)
    const password = typeof req.body?.password === 'string' ? req.body.password : ''
    if (!email || !password) return fail(res, 400, 'Enter your email and password.')

    const user = await collection('users').findOne({ email })
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return fail(res, 401, 'Email or password is incorrect.')
    }

    if (!user.emailVerified) {
      const { code, delivery } = await issueOtp(user)
      return res.status(403).json({
        error: 'Verify your email to continue. We just sent you a new code.',
        needsVerification: true,
        email,
        delivered: delivery.delivered,
        emailChannel: delivery.channel,
        ...otpDebug(code),
      })
    }

    const token = await createSession(user._id)
    setSessionCookie(res, token)
    res.json({ ok: true, user: publicUser(user) })
  }),
)

/** POST /api/auth/logout — revoke the current session. */
router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    await destroySession(readSessionToken(req))
    clearSessionCookie(res)
    res.json({ ok: true })
  }),
)

/** GET /api/auth/session — who is signed in, if anyone. */
router.get(
  '/session',
  asyncHandler(async (req, res) => {
    res.json({ user: publicUser(req.user) })
  }),
)

export default router
