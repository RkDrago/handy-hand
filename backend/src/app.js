import express from 'express'

import { requireAdmin, requireSameOrigin, requireUser, session } from './auth.js'
import { config } from './config.js'
import { isConnected } from './db/index.js'
import adminRouter from './routes/admin.js'
import authRouter from './routes/auth.js'
import conversationsRouter from './routes/conversations.js'
import metaRouter from './routes/meta.js'
import profileRouter from './routes/profile.js'
import uploadsRouter from './routes/uploads.js'
import workersRouter from './routes/workers.js'

/**
 * Build the Express app.
 *
 * MongoDB must already be connected (`connectDb()` in server.js, or in tests).
 * `sessionMiddleware` is a test seam: production uses the cookie session above.
 */
export function createApp({ sessionMiddleware } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', true)

  app.use(express.json({ limit: '256kb' }))

  // Identity: cookie → session document in MongoDB → user. `req.user` is either
  // the user document or null. Auth writes are same-origin checked inside.
  app.use(sessionMiddleware ?? session())

  // Liveness — public, and it reports whether MongoDB is connected.
  app.get('/health', (req, res) => {
    res.json({
      ok: true,
      env: config.appEnv,
      demoData: config.isDemo,
      database: isConnected() ? 'connected' : 'disconnected',
      email: config.resendApiKey ? 'resend' : config.isDemo ? 'console' : 'missing-key',
    })
  })

  // Everything under /api is personal data.
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    next()
  })

  // Public catalogue and directory, so anyone can browse before signing in.
  app.use('/api', metaRouter)
  app.use('/api/workers', workersRouter)

  // Auth: register / verify-otp / resend-otp / login / logout / session.
  app.use('/api/auth', authRouter)

  // Everything below needs a verified, signed-in user, and writes are same-origin.
  // Origin is checked first so a foreign origin always gets 403, not 401.
  const guarded = [requireSameOrigin, requireUser]
  app.use('/api', ...guarded, profileRouter)
  app.use('/api', ...guarded, conversationsRouter)
  app.use('/api', ...guarded, uploadsRouter)

  // Admin: a signed-in user whose role is `admin`.
  app.use('/api/admin', requireSameOrigin, requireAdmin, adminRouter)

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not found' })
  })

  app.get('/', (req, res) => {
    res.json({
      name: 'HandyHands API',
      frontend: config.appOrigin,
      admin: config.adminOrigin,
      endpoints: ['/health', '/api/categories', '/api/workers', '/api/auth/session', '/api/admin/stats'],
    })
  })

  // eslint-disable-next-line no-unused-vars -- Express needs the 4-arg signature.
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({
        error: `That upload is too large (limit ${Math.round(config.maxUploadBytes / 1024 / 1024)} MB).`,
      })
    }
    console.error('[handyhands]', err?.stack ?? err?.message ?? err)
    return res.status(500).json({ error: 'Something went wrong.' })
  })

  return app
}
