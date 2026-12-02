import { createApp } from './app.js'
import { config } from './config.js'
import { closeDb, connectDb } from './db/index.js'
import { seedDemoData } from './db/seed.js'

await connectDb()

// Demo mode is self-contained: booting it alone gives a working app with demo
// accounts. Production mode never seeds anything.
if (config.seedDemoData) {
  try {
    const created = await seedDemoData()
    console.log(
      `[demo] demo data ready in "${config.mongoDb}" ` +
        `(admin ${created.admin}, customers ${created.customers}, new workers ${created.workers})`,
    )
  } catch (error) {
    console.warn(`[demo] could not seed demo data: ${error.message}`)
  }
}

const app = createApp()

const server = app.listen(config.port, () => {
  console.log(`HandyHands API listening on http://localhost:${config.port}`)
  console.log(`Dataset:  ${config.appEnv.toUpperCase()} — MongoDB database "${config.mongoDb}"`)
  console.log(`Web app (APP_ORIGIN):     ${config.appOrigin}`)
  console.log(`Admin console:            ${config.appOrigin}/admin`)
  console.log(`MongoDB: ${config.mongoDb} @ ${config.mongoUri}`)
  if (config.isDemo) {
    console.log(
      '\n  Demo mode: signup codes are returned in API responses and demo accounts are\n' +
        `  seeded with known passwords (${config.adminEmail} / ${config.adminPassword}).\n` +
        '  Set APP_ENV=production for real data (see backend/.env.example).\n',
    )
  } else if (!config.resendApiKey) {
    console.warn(
      '\n⚠  APP_ENV=production but RESEND_API_KEY is not set — no verification email\n' +
        '   can be delivered. Add a Resend key to backend/.env (see README).\n',
    )
  }
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(async () => {
      await closeDb()
      process.exit(0)
    })
    // Do not hang forever on keep-alive connections.
    setTimeout(() => process.exit(0), 3000).unref()
  })
}
